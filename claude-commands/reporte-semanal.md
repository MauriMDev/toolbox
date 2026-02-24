# Generar Reporte Semanal

Genera el reporte semanal en PDF para cualquier proyecto git.

**Argumentos opcionales:** `$ARGUMENTS`
- `--repo <path>` — ruta al repositorio git (por defecto: repo actual)
- `--output <dir>` — directorio donde guardar el PDF (se pregunta si no se indica)
- `--week N` — usa la semana N pasada (ej. `--week 1` = semana pasada)
- `--from YYYY-MM-DD --to YYYY-MM-DD` — rango de fechas explícito

---

## Pasos a ejecutar

### 1. Determinar el repositorio git

Si `--repo` está en `$ARGUMENTS`, usa ese valor como `REPO_PATH`.

Si no está, ejecuta:

```bash
git rev-parse --show-toplevel
```

Usa la ruta devuelta como `REPO_PATH`. Si el comando falla (no es un repo git), detente y avisa al usuario.

### 2. Determinar el directorio de salida

Si `--output` está en `$ARGUMENTS`, usa ese valor como `OUTPUT_DIR`.

Si no está, **pregunta al usuario** antes de continuar:

> ¿En qué directorio quieres guardar el PDF? (ej. `D:\Desktop\reportes`)

Espera la respuesta y úsala como `OUTPUT_DIR`.

### 3. Calcular el rango de fechas

Determina el lunes y viernes de la semana objetivo:

- Si se pasó `--week N`, resta N semanas a la semana actual.
- Si se pasó `--from` y `--to`, úsalos directamente.
- Por defecto: semana actual (lunes al viernes).

La Semana 1 del proyecto es el 9 de febrero de 2026.
Calcula `weekNumber = floor((monday - 2026-02-09) / 7 días) + 1`, mínimo 1.

### 4. Leer el historial de git

Ejecuta estos comandos con Bash sobre `REPO_PATH`:

```bash
# Commits de la semana
git -C "<REPO_PATH>" log \
  --after="<YYYY-MM-DD lunes> 00:00:00" \
  --before="<YYYY-MM-DD viernes> 23:59:59" \
  --format="%H|%ad|%s" \
  --date=format:"%Y-%m-%d" \
  --reverse
```

```bash
# Stats de líneas
git -C "<REPO_PATH>" log \
  --after="<YYYY-MM-DD lunes> 00:00:00" \
  --before="<YYYY-MM-DD viernes> 23:59:59" \
  --numstat \
  --format=""
```

Reporta cuántos commits encontraste antes de continuar.

### 5. Generar el contenido JSON del reporte

Usando los commits y stats obtenidos, genera el siguiente JSON. Respeta el schema exacto — el script de renderizado lo requiere.

**Contexto del proyecto:**
- Plataforma SaaS de chatbots de WhatsApp con inteligencia artificial
- Permite a negocios configurar un asistente virtual que responde mensajes automáticamente
- Tech stack: Next.js, Express/TypeScript, PostgreSQL, MongoDB, Docker, GitHub Actions
- Proyecto de 12 semanas

**Reglas para el contenido:**
1. Lenguaje de negocio, accesible para un cliente no técnico
2. Si un día no tiene commits: "Día dedicado a reuniones de seguimiento, revisión de avances y planificación"
3. Agrupa commits relacionados bajo subsecciones temáticas lógicas
4. Funcionalidades: máximo 5, las más relevantes de la semana
5. Próximos pasos: 5-7 items concretos basados en el contexto del proyecto
6. Estado del proyecto: refleja el estado ACUMULADO hasta esta semana
7. En `resumen_ejecutivo`: menciona la cantidad de commits con `<strong>N commits</strong>` y líneas con `<strong>N líneas</strong>`

**Schema JSON requerido:**

```json
{
  "resumen_ejecutivo": "Párrafo de 3-4 oraciones en lenguaje de negocio. Menciona <strong>N commits</strong> y <strong>N líneas</strong>.",

  "dias": [
    {
      "titulo": "Lunes DD/MM - Título descriptivo",
      "secciones": [
        {
          "titulo": "Nombre de la subsección",
          "descripcion": "Frase introductoria o null",
          "items": ["Actividad 1", "Actividad 2"]
        }
      ]
    }
  ],

  "funcionalidades": [
    {
      "funcionalidad": "Nombre corto",
      "descripcion": "Qué hace en lenguaje simple",
      "beneficio": "Beneficio para el negocio"
    }
  ],

  "proximos_pasos": [
    "Próximo paso concreto con contexto"
  ],

  "estado_proyecto": [
    { "componente": "Nombre del componente", "estado": "✓ Descripción del estado" }
  ]
}
```

El array `dias` debe tener exactamente 5 elementos (Lunes a Viernes).

### 6. Guardar el JSON en un archivo temporal

Guarda el JSON generado en un archivo temporal usando la Write tool.

En Windows: `%TEMP%\report-content-<timestamp>.json`

### 7. Ejecutar el script de renderizado

```bash
node "D:\proyects\freelance\toolbox\tools\weekly-reporter\render-report.js" \
  --repo "<REPO_PATH>" \
  --output "<OUTPUT_DIR>" \
  --from <YYYY-MM-DD lunes> \
  --to <YYYY-MM-DD viernes> \
  --week-number <N> \
  --content "<ruta-al-temp-json>"
```

### 8. Reportar resultado

Cuando el script termine exitosamente, informa al usuario:
- La ruta completa del PDF generado
- El período que cubre
- La semana del proyecto

Si ocurre un error, muestra el mensaje de error completo y sugiere cómo resolverlo.
