# 0046. Integraciones

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Otro programa ya podía entrar en la API con una [cuenta técnica](0014-identidad-relaciones-y-cuentas.md), pero no había forma de
decir para qué: qué datos manda, con qué versión, en qué organización está activo, qué ha llegado y cómo ha acabado.
Si el programa reenviaba lo mismo tras un corte, el efecto se repetía (dos avisos de la misma alarma), y para cortarlo
había que suspender la cuenta a mano.

## Decisión

- **Catálogo de conectores en el código** (`features/integraciones/domain/conectores.ts`). Cada conector dice su
  canal (API, eventos o ficheros), su versión, su configuración, los eventos que admite con sus datos y los permisos
  que necesita. Lo que no está en el catálogo no se acepta: ni un tipo de evento nuevo ni un campo de más. El primero
  es **sensores**: medidas de un punto de medida y alarmas de una máquina.
- **Se activa por organización** con una cuenta técnica activa de esa organización que tenga los permisos del
  conector. Una cuenta sirve a una sola integración. Si su rol da más permisos de los necesarios, se avisa al darla de
  alta para que se le quiten.
- **Un evento hace lo mismo que haría una persona**, por la misma ruta de la API, con los permisos y la auditoría de la
  cuenta técnica: una medida es una lectura del punto (que puede abrir una orden condicional) y una alarma es un
  **aviso**, nunca una orden planificada ni una acción sobre la máquina. Abrir avisos se elige en la configuración; si
  no, la alarma se apunta sin efecto.
- **Sin repeticiones.** Cada evento trae una clave. La misma clave otra vez no repite el efecto: se cuenta el intento y
  se devuelve lo que pasó. Si falló, se puede reenviar con la misma clave. La misma clave con otros datos se rechaza.
- **Supervisión.** Cada integración enseña sus eventos, su estado, los intentos, el error y la correlación de la
  petición. Pausar rechaza los eventos hasta reanudar; revocar anula la credencial, suspende la cuenta y no tiene
  vuelta. Pausar y revocar piden motivo y quedan en la auditoría. Nada de esto toca a otra organización.

## Consecuencias

- Un conector nuevo es código y pruebas, no configuración: no se puede inventar uno desde la pantalla.
- Los datos que manda una integración se validan dos veces: contra el catálogo y en la ruta de siempre.
- Queda pendiente el canal de ficheros (importación con simulación previa) y la API versionada por operación.
