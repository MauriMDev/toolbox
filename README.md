# toolbox

Herramientas personales para proyectos: scripts, comandos de Claude Code, utilidades de IA, etc.

## Setup en una máquina nueva

### 1. Clonar el repo

```bash
cd D:\proyects\freelance
git clone https://github.com/tu-usuario/toolbox
```

### 2. Instalar dependencias de las herramientas

```bash
cd toolbox/tools/weekly-reporter
npm install
```

### 3. Activar los comandos de Claude Code

Copiar los slash commands al directorio global de Claude:

```bash
# Windows
copy "D:\proyects\freelance\toolbox\claude-commands\reporte-semanal.md" "%USERPROFILE%\.claude\commands\reporte-semanal.md"
```

Listo. Los comandos estarán disponibles en cualquier proyecto con `/reporte-semanal`.

---

## Herramientas incluidas

### `tools/weekly-reporter`

Genera reportes semanales en PDF a partir del historial de git y contenido generado por Claude Code.

**Uso:** a través del slash command `/reporte-semanal` en Claude Code.

## Comandos de Claude Code

### `claude-commands/reporte-semanal.md`

Genera el reporte semanal en PDF para cualquier proyecto git.
Documentación del slash command incluida en el mismo archivo.
