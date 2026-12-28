// Only the default Ollama registry. A community namespace cannot contain a host,
// a path traversal component, a port or command-line options.
export const familyName=s=>typeof s==='string'&&s.length<=128&&/^[a-z0-9][a-z0-9_.-]*$/i.test(s)&&!s.includes('..');
export function localName(s){
  if(typeof s!=='string'||s.length>300||/(^|[/:.-])cloud($|[/:.-])/i.test(s))return false;
  const [path,tag,...rest]=s.split(':');
  const parts=path.split('/');
  if(rest.length||parts.length>2||!parts.every(familyName))return false;
  if(parts.length===2&&!/^[a-z0-9][a-z0-9_-]*$/i.test(parts[0]))return false;
  return tag===undefined||familyName(tag);
}
export const canonical=s=>s.includes(':')?s:s+':latest';
