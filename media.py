"""Read one public resource, without browser credentials or private-network access."""
import sys, os, json, http.client, socket, ipaddress, ssl, re, mimetypes, shutil, zlib
from html.parser import HTMLParser
from urllib.parse import urlsplit, urljoin, parse_qs, unquote, quote
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent/'.media/packages'))

# The login service does not inherit the terminal's SSL_CERT_FILE.
def https_context():
    context=ssl.create_default_context()
    for bundle in (Path('/etc/ssl/cert.pem'),Path(__file__).resolve().parent/'.media/packages/certifi/cacert.pem'):
        if bundle.is_file():context.load_verify_locations(cafile=str(bundle))
    return context

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ignore=0
        self.lines=[]
        self.title=[]
        self.in_title=False
        self.skip={'script','style','nav','footer','form','noscript','svg','template','aside'}
    def handle_starttag(self,tag,attrs):
        if tag in self.skip:self.ignore+=1
        if tag=='title':self.in_title=True
        if tag in ('br','p','h1','h2','h3','h4','li','div','pre','tr'): self.lines.append('\n')
    def handle_endtag(self,tag):
        if tag in self.skip:self.ignore=max(0,self.ignore-1)
        if tag=='title':self.in_title=False
        if tag in ('p','li','div','h1','h2','h3','pre','tr'):self.lines.append('\n')
    def handle_data(self,d):
        if self.in_title:self.title.append(d)
        elif not self.ignore:self.lines.append(d)

def public_target(url):
    p=urlsplit(url)
    if p.scheme!='https' or not p.hostname or p.username is not None or p.password is not None or p.port not in (443,None):
        raise ValueError("Use a public HTTPS link without credentials or custom ports.")
    host=p.hostname.encode("idna").decode()
    addresses=socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)
    for entry in addresses:
        addr=ipaddress.ip_address(entry[4][0])
        if not addr.is_global or addr.is_multicast or addr.is_reserved or (addr.version==6 and (addr.ipv4_mapped or addr.sixtofour or addr.teredo or addr in ipaddress.ip_network('64:ff9b::/96'))):
            raise ValueError("Only public internet addresses are supported.")
    return p,host,addresses

def emit(name,kind,body):
    clean=re.sub(r'[\x00-\x1f/\\:]','_',name).strip('. ')[:200] or 'Resource'
    print(json.dumps(dict(name=clean,type=kind)),flush=True)
    if isinstance(body,str):sys.stdout.buffer.write(body.encode())
    else:shutil.copyfileobj(body,sys.stdout.buffer,65536)

def captions(video):
    if not re.fullmatch(r'[\w-]{11}',video,re.ASCII):raise ValueError('Use a link to a single YouTube video.')
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
        tracks=list(YouTubeTranscriptApi().list(video))
        track=next((x for x in tracks if not x.is_generated),tracks[0])
        lines=['[%02d:%02d] %s'%(s.start//60,s.start%60,s.text) for s in track.fetch()]
        if not lines:raise ValueError()
    except Exception:
        raise ValueError('Public captions were unavailable. Attach a caption file or recording you have permission to use.')
    emit('YouTube '+video+' · '+track.language+'.txt','text/plain','\n'.join(lines))

def read_link(url):
    for _ in range(6):
        p,host,addresses=public_target(url)
        if host in {'www.youtube.com','youtube.com','m.youtube.com','youtu.be','music.youtube.com'}:
            return captions((parse_qs(p.query).get('v') or [p.path.strip('/').split('/')[-1]])[0])
        con=http.client.HTTPSConnection(host,timeout=25,context=https_context())
        # Pin the actual TCP connection to a checked address, retaining hostname TLS validation.
        def connect(*args,**kwargs):
            for family,typ,proto,_,address in addresses:
                s=socket.socket(family,typ,proto)
                s.settimeout(20)
                try:s.connect(address);return s
                except OSError:s.close()
            raise OSError('Unreachable')
        con._create_connection=connect
        target=quote(p.path or '/',safe="/%:@!$&'()*+,;=-._~")
        if p.query:target+='?'+quote(p.query,safe="/%:@!$&'()*+,;=?-._~")
        con.request('GET',target,headers={'User-Agent':'AuraLearn/1.0 (user-requested reading)','Accept-Encoding':'identity'})
        r=con.getresponse()
        if r.status in (301,302,303,307,308):
            url=urljoin(url,r.getheader('Location',''));con.close();continue
        if r.status!=200:raise ValueError(f'The site returned HTTP {r.status}. Try a public file or paste the material.')
        enc=(r.getheader('Content-Encoding') or 'identity').strip().lower()
        mime=r.headers.get_content_type()
        if mime in ('text/html','application/xhtml+xml'):
            if enc not in ('identity','gzip','deflate'):raise ValueError('The server requires a different download format.')
            data=r.read(16*1024*1024+1)
            if len(data)>16*1024*1024:raise ValueError('Page too large to extract. Attach the downloaded document.')
            if enc in ('gzip','deflate'):
                dec=zlib.decompressobj(16+zlib.MAX_WBITS if enc=='gzip' else zlib.MAX_WBITS)
                data=dec.decompress(data,16*1024*1024+1)
                if len(data)>16*1024*1024:raise ValueError('Page too large to extract. Attach the downloaded document.')
            doc=Page();doc.feed(data.decode(r.headers.get_content_charset() or 'utf-8',errors='replace'))
            text='\n'.join(x.strip() for x in ''.join(doc.lines).splitlines() if x.strip())
            if not text:raise ValueError("No readable text. Paste the content or use a direct file link.")
            return emit((''.join(doc.title).strip() or host)[:130]+'.txt','text/plain',text)
        if enc!='identity':raise ValueError('The server requires a different download format.')
        name=unquote(p.path.rsplit('/',1)[-1]) or host
        if mime not in ('application/octet-stream','binary/octet-stream'):
            ext=mimetypes.guess_extension(mime)
            if ext and mimetypes.guess_type(name)[0]!=mime:name=name[:150]+ext
        if mime in ('application/javascript','image/svg+xml') or name.lower().endswith(('.exe','.dmg','.command','.app','.pkg','.sh','.html','.svg')):
            raise ValueError('Unsupported download. Use a document or media link.')
        return emit(name,mime,r)
    raise ValueError('Too many redirects.')

if __name__=='__main__':
    try:read_link(sys.stdin.read().strip())
    except ValueError as error:
        sys.stderr.write(str(error)[:240]);sys.exit(1)
    except Exception:
        sys.stderr.write("The public link could not be read. Check the address and connection.");sys.exit(1)
