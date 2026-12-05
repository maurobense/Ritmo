// The deadline covers headers AND body: a response can start and then stop arriving.
export async function requestJson(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(url, { ...options, signal: controller.signal });
        const value = response.status === 204 ? undefined : await response.json().catch(error=>{if(response.ok)throw error;return {};});
        return { response, value };
      })(),
      new Promise((_, reject) => { timer = setTimeout(() => {
        controller.abort(); reject(new Error('La respuesta tardó demasiado.'));
      }, timeoutMs); }),
    ]);
  } finally { clearTimeout(timer); }
}
