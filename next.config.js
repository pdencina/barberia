/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enlace pedido: /alumnos-Levels (también funciona en minúsculas).
  async rewrites() {
    return [{ source: "/alumnos-levels", destination: "/alumnos-Levels" }];
  },
  // El agente de WhatsApp lee archivos (malla del curso) desde el disco: hay que incluirlos en la función del webhook.
  experimental: { outputFileTracingIncludes: { "/api/agente/whatsapp/webhook": ["./src/lib/agente/archivos/**/*"], "/api/agente/chats/enviar-malla": ["./src/lib/agente/archivos/**/*"] } },
};

module.exports = nextConfig;
