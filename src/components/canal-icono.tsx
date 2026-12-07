// Logos pequeños de los canales de mensajes. Solo para diferenciar de dónde viene cada conversación.
export type Canal = "whatsapp" | "instagram";

export function CanalIcono({ canal, className = "h-4 w-4" }: { canal: Canal; className?: string }) {
  if (canal === "instagram") {
    return (
      <svg viewBox="0 0 24 24" className={className} role="img" aria-label="Instagram">
        <defs><linearGradient id="ig-grad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#feda75" /><stop offset=".35" stopColor="#fa7e1e" /><stop offset=".6" stopColor="#d62976" /><stop offset=".8" stopColor="#962fbf" /><stop offset="1" stopColor="#4f5bd5" /></linearGradient></defs>
        <rect x="1" y="1" width="22" height="22" rx="6.5" fill="url(#ig-grad)" />
        <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.8" />
        <circle cx="16.4" cy="7.6" r="1" fill="#fff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} role="img" aria-label="WhatsApp">
      <circle cx="12" cy="12" r="11" fill="#25D366" />
      <path d="M12 5.2a6.8 6.8 0 0 0-5.8 10.3l-.9 3.2 3.3-.9A6.8 6.8 0 1 0 12 5.2Zm3.9 9.5c-.2.5-1 .9-1.4 1-.4 0-.8.2-2.7-.6-2.3-.9-3.7-3.2-3.8-3.4-.1-.1-.9-1.2-.9-2.3s.6-1.6.8-1.9c.2-.2.4-.2.6-.2h.4c.1 0 .3 0 .5.4l.7 1.7c.1.1.1.3 0 .4l-.3.4-.3.3c-.1.1-.2.3-.1.4.5.9 1.2 1.6 2.1 2 .2.1.3.1.4-.1l.6-.7c.1-.2.3-.2.4-.1l1.6.8c.2.1.3.2.3.3 0 .2 0 .6-.2 1.1Z" fill="#fff" />
    </svg>
  );
}
