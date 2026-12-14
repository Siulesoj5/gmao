# Motor de fiabilidad

Basado en la librería [`reliability`](https://github.com/MatthewReid854/reliability) (LGPLv3).

Módulos previstos:

1. **Vida consumida por uso.** Fuerza de corte con el modelo de Kienzle, cargas en rodamientos y vida con la ISO 281; husillos de bolas con la ISO 3408; cilindros neumáticos por kilómetros recorridos.
2. **Predicción que aprende.** Ajuste de varias distribuciones (Weibull como principal), elección por BIC y criterio mecánico, actualización bayesiana y Weibayes.
3. **Diagnóstico por vibraciones.** Frecuencias de defecto de rodamientos calculadas por geometría, análisis de envolvente y zonas de severidad ISO 20816.
