# Botón «Solucionar con asistente OTI»

En **Mensajes → Mejorar el agente → Analizar**, cada falla de «Para corregir» tiene el botón **Solucionar con asistente OTI**.
Crea una tarea (issue) en GitHub con la falla, sin teléfonos ni correos. Un asistente la toma, corrige el código y abre un pull request. **El merge siempre lo aprueba una persona.**

Apagado por defecto: sin las variables de abajo, el botón responde «Aún no está conectado».

## Pasos de una sola vez

### Pablo (dueño del repositorio `pdencina/barberia`)
1. En GitHub → Settings → Secrets and variables → Actions → New repository secret: `ANTHROPIC_API_KEY` con una llave de Anthropic (consumo: normalmente centavos por tarea).
2. En el repositorio crear la etiqueta (label) `oti-solucionar`.
3. Agregar el archivo `.github/workflows/oti-solucionar.yml` (se sube desde la web de GitHub; el token de Claude no tiene permiso para esa carpeta):

```yaml
name: OTI solucionar
on:
  issues:
    types: [labeled]
jobs:
  oti:
    if: github.event.label.name == 'oti-solucionar'
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
      issues: write
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: |
            Resuelve la tarea de la issue #${{ github.event.issue.number }} siguiendo estrictamente sus instrucciones.
            Abre un pull request hacia main. No hagas merge.
```
   (Revisar la sintaxis vigente de `anthropics/claude-code-action` antes de usarlo.)

### Nico
1. En GitHub → Settings → Developer settings → Fine-grained tokens: crear un token solo para `pdencina/barberia` con permiso **Issues: Read and write**. No pegarlo en el chat.
2. En Vercel → Environment Variables (Production): `OTI_GITHUB_TOKEN` = el token. Opcionales: `OTI_GITHUB_REPO` (por defecto `pdencina/barberia`) y `OTI_ISSUE_LABEL` (por defecto `oti-solucionar`).
3. Redeploy.

## Cómo se usa desde el celular
1. En el panel, tocar **Solucionar con asistente OTI** en la falla.
2. Llega aviso de GitHub cuando el asistente abre el pull request.
3. Revisar y hacer **Merge** desde la app de GitHub.
