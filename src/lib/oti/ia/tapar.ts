// Teléfonos, correos y RUT no salen del sistema: antes de llamar a la IA se cambian por una etiqueta («{{tel1}}») y al volver se pone el dato real.
// Una bóveda por pregunta. Pura.
export class Boveda {
  private datos = new Map<string, string>();
  private etiquetas = new Map<string, string>();
  private n = { tel: 0, correo: 0, rut: 0 };
  guardar(tipo: "tel" | "correo" | "rut", valor: string): string {
    const v = valor.trim();
    const ya = this.etiquetas.get(v); if (ya) return ya;
    const e = `{{${tipo}${++this.n[tipo]}}}`;
    this.etiquetas.set(v, e); this.datos.set(e, v);
    return e;
  }
  tapar(texto: string): string {
    return String(texto ?? "")
      .replace(/\{\{|\}\}/g, " ") // nadie puede escribir una etiqueta a mano
      .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (m) => this.guardar("correo", m))
      .replace(/\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b/g, (m) => this.guardar("rut", m))
      .replace(/(?<![\w{])\+?\d(?:[ .-]?\d){7,14}(?!\w)/g, (m) => (/^\d{4}-\d{2}-\d{2}/.test(m) ? m : this.guardar("tel", m)));
  }
  destapar(texto: string): string {
    return String(texto ?? "").replace(/\{\{(?:tel|correo|rut)\d+\}\}/g, (e) => this.datos.get(e) ?? "(dato no disponible)");
  }
}
/** Para guardar textos: sin ningún dato de contacto. */
export const sinContacto = (t: string) => new Boveda().tapar(t).replace(/\{\{(tel|correo|rut)\d+\}\}/g, "[$1]");
