// Enostranski PDF A4 iz slike na platnu (JPEG). Brez zunanjih knjižnic, zato č š ž delujejo brez pisav.
function canvasToPdf(canvas){
  const b64=canvas.toDataURL('image/jpeg',0.9).split(',')[1], bin=atob(b64);
  const img=Uint8Array.from(bin,c=>c.charCodeAt(0));
  const enc=new TextEncoder(), parts=[], off=[]; let len=0;
  const put=x=>{const u=typeof x==='string'?enc.encode(x):x; parts.push(u); len+=u.length;};
  const obj=(n,body)=>{off[n]=len; put(n+' 0 obj\n'); body(); put('\nendobj\n');};
  const content='q 595.28 0 0 841.89 0 0 cm /I Do Q';
  put('%PDF-1.4\n');
  obj(1,()=>put('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2,()=>put('<</Type/Pages/Kids[3 0 R]/Count 1>>'));
  obj(3,()=>put('<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>'));
  obj(4,()=>{put(`<</Type/XObject/Subtype/Image/Width ${canvas.width}/Height ${canvas.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${img.length}>>\nstream\n`); put(img); put('\nendstream');});
  obj(5,()=>put(`<</Length ${content.length}>>\nstream\n${content}\nendstream`));
  const xref=len;
  put('xref\n0 6\n0000000000 65535 f \n');
  for(let n=1;n<=5;n++) put(String(off[n]).padStart(10,'0')+' 00000 n \n');
  put(`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts,{type:'application/pdf'});
}
