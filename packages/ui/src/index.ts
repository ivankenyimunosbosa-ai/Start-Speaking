export const tokens = {
  color: {
    primaryStrong: '#1B3FA8', primary: '#2F5BD3', primaryTint: '#EAF0FF',
    ink: '#0F1B2D', muted: '#42506A', surface: '#F7F8FA', paper: '#FFFFFF',
    accent: '#8A4108', accentTint: '#FFF3E8', success: '#176037', error: '#A31C32',
  },
  dark: { ink: '#EDF2FF', muted: '#BCC9E5', surface: '#111A2D', paper: '#19253B' },
  font: { body: 'Inter, system-ui, sans-serif', heading: 'Space Grotesk, system-ui, sans-serif' },
  spacing: { sm: 8, md: 16, lg: 24, xl: 32, touch: 44 },
} as const;

export const messages = {
  'es-ES': {
    app: 'Inglés para ingenieros', employee: 'Empleado', company: 'Empresa', admin: 'Administración',
    email: 'Correo electrónico', password: 'Contraseña', totp: 'Código de verificación',
    login: 'Iniciar sesión', logout: 'Cerrar sesión', invalid: 'Revisa tus datos e inténtalo de nuevo.',
    unavailable: 'El servicio no está disponible. Vuelve a intentarlo en unos minutos.',
    welcome: 'Bienvenido', choose: 'Elige cómo quieres acceder.',
  },
};
