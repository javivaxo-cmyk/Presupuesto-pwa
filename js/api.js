/**
 * Cliente HTTP de solo lectura hacia Google Apps Script (LifeOS).
 */

export async function fetchLifeOSData(scriptUrl, token) {
  const urlStr = String(scriptUrl || '').trim();
  const tokStr = String(token || '').trim();

  if (!urlStr) {
    throw new Error('Falta configurar la URL del Web App de Apps Script.');
  }
  if (!tokStr) {
    throw new Error('Falta configurar el token de acceso.');
  }

  let endpoint;
  try {
    endpoint = new URL(urlStr);
  } catch {
    throw new Error('La URL de Apps Script no tiene un formato válido.');
  }

  endpoint.searchParams.set('token', tokStr);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);

  try {
    const resp = await fetch(endpoint.toString(), {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
      signal: controller.signal
    });

    if (!resp.ok) {
      throw new Error(`El servidor respondió con estado HTTP ${resp.status}.`);
    }

    const text = await resp.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('La respuesta no es JSON válido. Revisa que el Web App esté publicado como "Cualquier usuario".');
    }

    if (json && json.error) {
      throw new Error(String(json.error));
    }

    if (!json || !json.reglas || !Array.isArray(json.transacciones)) {
      throw new Error('El JSON recibido no coincide con el esquema esperado de LifeOS.');
    }

    return json;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al conectar con Google Drive.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
