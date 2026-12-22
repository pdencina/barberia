import assert from "node:assert";
import { extraerEcosTelefono } from "../src/lib/agente/eco-telefono";

const aviso = (field: string, echoes: unknown[]) => ({ object: "whatsapp_business_account", entry: [{ changes: [{ field, value: { metadata: { phone_number_id: "106540352242922" }, message_echoes: echoes } }] }] });
const eco = { from: "15550783881", to: "16505551234", id: "wamid.X", type: "text", text: { body: "Hola" } };

assert.deepStrictEqual(extraerEcosTelefono(aviso("smb_message_echoes", [eco])), [{ phoneNumberId: "106540352242922", para: "16505551234", texto: "Hola" }]);
assert.strictEqual(extraerEcosTelefono(aviso("messages", [eco])).length, 0);
assert.strictEqual(extraerEcosTelefono(aviso("smb_message_echoes", [{ ...eco, type: "revoke" }, { ...eco, to: undefined }])).length, 0);
assert.strictEqual(extraerEcosTelefono(aviso("smb_message_echoes", [{ ...eco, type: "image" }]))[0].texto, "[imagen]");
assert.strictEqual(extraerEcosTelefono(null).length, 0);
console.log("eco-telefono OK");
