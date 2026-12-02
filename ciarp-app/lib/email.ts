// Envío de correos transaccionales del sistema.
//
// El sistema está desacoplado del proveedor: en desarrollo se imprime la URL de
// restablecimiento en la consola (para poder probar el flujo sin SMTP), y en
// producción se usa el proveedor configurado por variables de entorno.
//
// Nunca se loguea el token en producción fuera del correo.

export type CorreoReset = {
  to: string;
  resetUrl: string;
};

async function enviarPorResend({ to, resetUrl }: CorreoReset): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? "no-reply@unimilitar.edu.co";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to,
      subject: "Restablecimiento de contraseña — CIARP",
      html: `
        <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en CIARP.</p>
        <p>El enlace es válido por 30 minutos y solo puede usarse una vez:</p>
        <p><a href="${resetUrl}">Restablecer contraseña</a></p>
        <p>Si no solicitaste este cambio, ignora este mensaje.</p>
      `,
    }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Resend delivery failed: ${response.status} ${body}`);
  }
}

export async function enviarCorreoReset(correo: CorreoReset): Promise<void> {
  if (process.env.RESEND_API_KEY) {
    await enviarPorResend(correo);
    return;
  }

  // SMTP institucional: integrar aquí un proveedor (Nodemailer / nodemailer-html).
  // if (process.env.SMTP_HOST) { ... }

  // En producción NO se imprime el token: los logs de Vercel quedan en texto
  // plano y cualquiera con acceso al proyecto podría reutilizar el enlace.
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Correo transaccional no configurado: define RESEND_API_KEY (y RESEND_FROM) para enviar el restablecimiento de contraseña.",
    );
  }

  // Fallback de desarrollo: imprime la URL para poder completar el flujo local.
  console.log(
    `[auth][DEV] Correo de restablecimiento para ${correo.to}: ${correo.resetUrl}`,
  );
}
