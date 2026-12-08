export const STATEMENT_PASSWORD_TYPES = Object.freeze(["mobile", "email", "gst"])

export function statementPasswordFor(profile, type) {
  if (!profile || !STATEMENT_PASSWORD_TYPES.includes(type)) throw new Error("Choose a registered mobile number, email address, or GSTIN as the file password.")
  const value = type === "mobile"
    ? String(profile.mobile || "").replace(/\D/g, "")
    : type === "email"
      ? String(profile.email || "").trim().toLowerCase()
      : String(profile.gstNumber || "").replace(/\s+/g, "").toUpperCase()
  if (!value) throw new Error(`This profile has no registered ${type === "gst" ? "GSTIN" : type} to use as the password.`)
  return value
}

function maskedValue(profile, type) {
  const value = statementPasswordFor(profile, type)
  if (type === "mobile") return `••••••${value.slice(-4)}`
  if (type === "email") {
    const [local, domain = ""] = value.split("@")
    return `${local.slice(0, 1)}••••@${domain}`
  }
  return value.length > 6 ? `${value.slice(0, 2)}••••${value.slice(-4)}` : `${value.slice(0, 1)}••••`
}

export function statementPasswordChoices(profile) {
  return STATEMENT_PASSWORD_TYPES.flatMap(type => {
    try { return [{ type, masked: maskedValue(profile, type) }] }
    catch { return [] }
  })
}

export function statementPasswordTypeLabel(type) {
  return type === "mobile" ? "registered mobile number" : type === "email" ? "registered email address" : "registered GSTIN"
}

export async function protectStatementPdf(blob, password) {
  const { encryptPDF } = await import("@pdfsmaller/pdf-encrypt")
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const encrypted = await encryptPDF(bytes, password)
  return new Blob([encrypted], { type: "application/pdf" })
}

function bytesToBase64(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  let binary = ""
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  return btoa(binary)
}

export async function protectStatementExcel({ bytes, token, admin = false, profileId = "", passwordType }) {
  const endpoint = admin
    ? `/api/admin/profiles/${encodeURIComponent(profileId)}/statement/encrypt-excel`
    : "/api/client/statement/encrypt-excel"
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fileBase64: bytesToBase64(bytes), passwordType })
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || "Could not password-protect the Excel statement.")
  }
  return response.blob()
}