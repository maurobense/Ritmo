export async function loadPeriod(request, read, timeoutMs = 12000) {
  request.pending=true; delete request.error; delete request.status;
  let timer;
  try {
    const rows=await Promise.race([read(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('El resumen tardó demasiado. Podés volver a intentarlo.')),timeoutMs);})]);
    if(!Array.isArray(rows))throw new Error('No pudimos leer el resumen. Volvé a intentarlo.');
    request.rows=rows;
  }catch(error){request.error=error.message;request.status=error.status;}
  finally{clearTimeout(timer);request.pending=false;}
}
