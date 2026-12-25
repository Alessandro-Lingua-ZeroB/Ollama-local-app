"""Parsing locale. Nessun file degli archivi viene eseguito o estratto sul disco."""
import sys, json, zipfile, io, re, csv
from pathlib import PurePosixPath
from xml.etree import ElementTree as ET
def validate(z):
    infos=z.infolist()
    if len(infos)>2500 or sum(i.file_size for i in infos)>160*1024*1024:
        raise ValueError('Archivio troppo grande')
    for i in infos:
        path=PurePosixPath(i.filename.replace('\\','/'))
        if i.flag_bits & 1 or path.is_absolute() or '..' in path.parts:
            raise ValueError('Archivio protetto o non valido')
def extract(data,ext):
    text=''
    tables=[]
    if ext=='pdf':
        try:
            import fitz
            with fitz.open(stream=data,filetype='pdf') as pdf:
                if pdf.needs_pass:raise ValueError('PDF protetto')
                for i,page in enumerate(pdf):
                    if i>=300 or len(text)>400000:break
                    line=page.get_text()
                    if line.strip():text+=f'\n[Pagina {i+1}]\n'+line
        except ImportError:
            from pypdf import PdfReader
            for i,page in enumerate(PdfReader(io.BytesIO(data)).pages):
                if i>=300 or len(text)>400000:break
                text+=page.extract_text()+'\n'
    elif ext in ('docx','xlsx','zip'):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            validate(z)
            if ext=='docx':
                raw=z.read('word/document.xml')
                if b'<!' in raw:raise ValueError('XML non ammesso')
                ns='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
                text='\n'.join(''.join(n.text or '' for n in p.iter(ns+'t')) for p in ET.fromstring(raw).iter(ns+'p'))
            elif ext=='xlsx':
                import openpyxl
                for n in z.namelist():
                    if n.endswith(('.xml','.rels')) and b'<!DOCTYPE' in z.read(n).upper():raise ValueError('XML non ammesso')
                book=openpyxl.load_workbook(io.BytesIO(data),read_only=True,data_only=True,keep_links=False)
                for ws in book.worksheets[:20]:
                    rows=[]
                    for row in ws.iter_rows(max_row=min(ws.max_row or 500,500),max_col=min(ws.max_column or 40,40),values_only=True):
                        if len(text)>400000:break
                        cells=[str(x)[:500] if x is not None else '' for x in row]
                        if not rows:text+='\n['+ws.title+']\n'
                        rows.append(cells);text+='\t'.join(cells)+'\n'
                    tables.append([ws.title,rows])
                book.close()
            else:
                for i in z.infolist():
                    text+=str(i.file_size)+' B · '+i.filename+'\n'
                    if i.file_size<50000 and i.filename.lower().endswith(('.txt','.md','.sql','.java','.js','.py','.ts','.json','.xml')) and len(text)<300000:
                        text+=z.read(i).decode('utf-8','replace')+'\n'
    else:
        text=data.decode('utf-8-sig','replace')
        if ext=='csv':
            import itertools
            try:dialect=csv.Sniffer().sniff(text[:4096],delimiters=',;\t|')
            except csv.Error:dialect='excel'
            tables=[['CSV',[r[:50] for r in itertools.islice(csv.reader(io.StringIO(text),dialect),500)]]]
        if ext=='json':
            try:text=json.dumps(json.loads(text),indent=2,ensure_ascii=False)
            except ValueError:pass
        if ext=='xml' and '<!' not in text:
            try:
                root=ET.fromstring(text);ET.indent(root);text=ET.tostring(root,encoding='unicode')
            except ET.ParseError:pass
    return {'text':text[:400000],'tables':tables,'cut':len(text)>400000}
try:
    mode=sys.argv[1]
    data=sys.stdin.buffer.read()
    if mode=='pack':
        if len(data)>256*1024*1024:raise ValueError('Archivio oltre 256 MB. Usa un backup locale.')
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
            z.writestr('LamaDesk.json',data)
        sys.stdout.buffer.write(buf.getvalue())
    elif mode=='unpack':
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if len(z.infolist())!=1 or z.getinfo('LamaDesk.json').file_size>256*1024*1024:raise ValueError('ZIP non valido o oltre 256 MB')
            sys.stdout.buffer.write(z.read('LamaDesk.json'))
    elif mode=='stats':
        import psutil
        print(json.dumps({'cpu':psutil.cpu_percent(.25),'ram':psutil.virtual_memory().percent}))
    elif mode=='format':
        from xml.dom import minidom
        if b'<!' in data:raise ValueError('XML non ammesso')
        print(minidom.parseString(data).toprettyxml(indent='  '))
    else:print(json.dumps(extract(data,sys.argv[2]),ensure_ascii=False))
except Exception as exc:
    print('Impossibile elaborare il file: '+str(exc)[:180],file=sys.stderr)
    sys.exit(1)
