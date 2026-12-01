import release from "./released-firmware.json";

let image: ArrayBuffer | undefined;
const decode = (value: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(value), c => c.charCodeAt(0));

export async function unlockReleasedFirmware(password: string): Promise<void> {
  if (image) return;
  try {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.trim()), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: decode(release.salt), iterations: release.iterations }, material,
      { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(release.iv),
      additionalData: new TextEncoder().encode(JSON.stringify(release.metadata)) }, key, decode(release.ciphertext));
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
    if (bytes.byteLength !== release.metadata.size || hash !== release.metadata.sha256) throw Error("Invalid release");
    image = bytes;
  } catch {
    throw Error("Could not unlock firmware. Check the password or reload the page.");
  }
}

export function getReleasedFirmware(): File {
  if (!image) throw Error("Unlock access before selecting release firmware.");
  return new File([image], release.metadata.filename, { type: "application/octet-stream" });
}

// Only the matching Config Tool package may select the embedded OTA release.
// Bind both artifacts so a future embedded release cannot be substituted.
export async function resolveConfigToolRelease(file: File): Promise<File> {
  const expected = "a9ff861c38294e01a4be08934aeb984a111b374c3e1f7e81f4ff35ecf7ef4aca";
  if (file.size === 7601152) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
    const hex = Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
    if (hex === expected && release.metadata.sha256 === "90dec963f3d239fe66b40ca0e47f3d00dc5d7a04cfd4a6bbbb63057eb91d220f")
      return getReleasedFirmware();
  }
  throw Error("No verified OTA image is available for this FW package. Select its matching OTA .bin or use Config Tool.");
}
