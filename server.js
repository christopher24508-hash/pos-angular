const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');

const app = express();
app.use(cors());
app.use(express.json());

// CONFIGURA AQUÍ TU GMAIL Y TU CONTRASEÑA DE APLICACIÓN (16 LETRAS)
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'angel24515@cbtis75.edu.mx',
    pass: 'utfm vewq otrm xtbr'
  }
});

app.post('/api/enviar-codigo', async (req, res) => {
  const { correo, nombre, codigo } = req.body;

  if (!correo || !codigo) {
    return res.status(400).json({ ok: false, error: 'Faltan datos' });
  }

  try {
    await transporter.sendMail({
      from: '"marcatech POS" <TU_CORREO_GMAIL@gmail.com>',
      to: correo,
      subject: `Código de acceso marcatech: ${codigo}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px; max-width: 400px;">
          <h2 style="color: #0f172a; margin-top: 0;">🛒 Acceso a marcatech</h2>
          <p>Hola <strong>${nombre || 'Usuario'}</strong>,</p>
          <p>Tu código de verificación de 6 dígitos para ingresar a caja es:</p>
          <div style="background: #eff6ff; color: #2563eb; font-size: 28px; font-weight: bold; letter-spacing: 6px; text-align: center; padding: 14px; border-radius: 8px; margin: 16px 0;">
            ${codigo}
          </div>
          <p style="font-size: 12px; color: #64748b;">Si no solicitaste este código, ignora este mensaje.</p>
        </div>
      `
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('Error enviando correo:', error);
    res.status(500).json({ ok: false, error: 'No se pudo enviar el correo' });
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor de correos marcatech corriendo en http://localhost:${PORT}`);
});