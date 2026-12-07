export function createOtpRequestPayload(email) {
  return { email: email.trim().toLowerCase() }
}

export function createOtpVerifyPayload({ mode, email, code, fullName, role }) {
  const payload = {
    email: email.trim().toLowerCase(),
    code: code.trim(),
  }

  if (mode === 'signup') {
    payload.full_name = fullName.trim()
    payload.role = role
  }

  return payload
}
