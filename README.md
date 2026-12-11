# LifeOS Finanzas PWA

Aplicación web progresiva (PWA) de **solo lectura**, diseñada para **iPhone 16e** (390×844 OLED, Dynamic Island y Safe Areas de iOS), conectada directamente a tu libro **LifeOS** en Google Drive mediante un Web App de Google Apps Script.

> **Importante:** Esta app **no** permite capturar transacciones (se siguen capturando desde tu Atajo de iPhone).

## Características principales
1. **Dashboard jerárquico en la pantalla de inicio:**
   - **1. Saldo total de TDC** *(única métrica sin filtro de quincena; incluye conciliación + movimientos posteriores y cobertura contra la próxima nómina)*.
   - **2. Gasto total de la quincena** *(desglose Crédito / Débito / Vales y días restantes para el siguiente pago)*.
   - **3. Monto pendiente para gastos fijos de la quincena** *(con selector rápido entre Quincena y Mes, y desglose por concepto)*.
2. **Calendario quincenal real de nómina (`WORKDAY.INTL`):**
   - Q1 inicia el último día hábil del mes anterior; Q2 inicia el 15 (o viernes anterior si cae en fin de semana).
   - Las compras del día de nómina abren automáticamente el nuevo periodo.
3. **Simulador de escenarios (What-If):**
   - Modela **ingreso por nómina** (2 o 3 quincenas), **ingresos extra**, **todo tu presupuesto** (agregar, editar, activar/desactivar o eliminar conceptos y montos) y **ahorros** (activar/desactivar o definir metas fijas / porcentaje).
   - Muestra en vivo el **Presupuesto total del escenario**, ahorro, ingresos y balance libre/déficit.

---

## Paso 1: Configurar el puente de solo lectura en Google Drive (Apps Script)
> **Importante:** Crea un proyecto independiente para no tocar tu `Code.gs` actual de LifeOS y no afectar tu Atajo de iPhone.

1. Entra a [script.google.com](https://script.google.com) y haz clic en **Nuevo proyecto**.
2. Pega el contenido del archivo [`apps-script/Code.gs`](./apps-script/Code.gs) dentro de `Code.gs` y guarda.
3. En **Configuración del proyecto** (ícono de engrane a la izquierda) → **Propiedades de la secuencia de comandos**, agrega estas dos propiedades:
   - **Propiedad:** `API_TOKEN` → **Valor:** una clave secreta larga inventada por ti.
   - **Propiedad:** `SPREADSHEET_ID` → **Valor:** el ID de tu libro **LifeOS** en Google Sheets (la cadena entre `/d/` y `/edit` en la URL de tu hoja).
4. Haz clic en **Implementar → Nueva implementación**:
   - **Tipo:** Aplicación web
   - **Ejecutar como:** Yo
   - **Quién tiene acceso:** Cualquier usuario
5. Autoriza los permisos de lectura cuando te lo pida y copia la **URL de la aplicación web** (termina en `/exec`).

---

## Paso 2: Publicar en GitHub Pages
1. Repositorio configurado: `https://github.com/javivaxo-cmyk/Presupuesto-pwa.git` (rama `main`, sin datos personales ni credenciales).
2. En GitHub, ve a **Settings → Pages**:
   - **Source:** Deploy from a branch
   - **Branch:** `main` / `/ (root)` → **Save**.
3. Espera ~1 minuto y abre la URL `https://javivaxo-cmyk.github.io/Presupuesto-pwa/`.

---

## Paso 3: Instalar en tu iPhone 16e y conectar
1. Abre la URL de GitHub Pages en **Safari** en tu iPhone 16e.
2. Toca el botón **⚙️ Configuración** arriba a la derecha:
   - Pega la **URL Web App (`/exec`)** de Apps Script.
   - Pega tu **Token (`API_TOKEN`)**.
   - Pulsa **Conectar y probar**.
   - *(Opcional: si ya lo probaste en tu computadora, puedes usar **Copiar link setup** para enviarte un enlace con `#setup=...` que configura tu iPhone en un toque).*
3. En Safari, toca **Compartir** (cuadro con flecha hacia arriba) → **Agregar a pantalla de inicio**.
4. Abre la app **Finanzas** desde tu pantalla de inicio.

---

## Verificación local (desarrollo)
```bash
node --test tests/finance-engine.test.mjs
```
