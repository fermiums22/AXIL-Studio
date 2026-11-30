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

// The existing 2.0.1 Config Tool distribution predates packaged browser OTA.
// Bind both artifacts so a future embedded release cannot be substituted.
export async function resolveConfigToolRelease(file: File): Promise<File> {
  const expected = "f5b3216ed3520a5f7e1708a8cd2a600f8b65a8dfae477330c97c5f8bdd204856";
  if (file.size === 7600640) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
    const hex = Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
    if (hex === expected && release.metadata.sha256 === "72f0c39702d45256426a7d4bbcd3eba9875f0af2f0c1b3ad3e390b01900c4f07")
      return getReleasedFirmware();
  }
  throw Error("No verified OTA image is available for this FW package. Select its matching OTA .bin or use Config Tool.");
}
