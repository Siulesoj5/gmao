// Generado por scripts/generate-api-types.mjs a partir de packages/contracts. No se edita a mano.

export interface paths {
    "/api/acerca": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Nombre del taller y enlace al código fuente
         * @description Sin sesión. Con la licencia AGPL, la pantalla enseña el enlace al código.
         */
        get: operations["getAcerca"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Todos los activos */
        get: operations["getActivos"];
        put?: never;
        /**
         * Dar de alta un activo
         * @description Responsables y administradores.
         */
        post: operations["postActivos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un activo */
        get: operations["getActivosById"];
        /**
         * Cambiar un activo
         * @description Responsables y administradores.
         */
        put: operations["putActivosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/uso": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Apuntar horas de uso
         * @description Suma las horas al contador de la máquina.
         */
        post: operations["postActivosByIdUso"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/codigo/{codigo}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un activo por su código (etiqueta QR) */
        get: operations["getActivosCodigoByCodigo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ajustes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Ver los ajustes
         * @description Administradores.
         */
        get: operations["getAjustes"];
        /**
         * Cambiar los ajustes
         * @description Administradores.
         */
        put: operations["putAjustes"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/asignables": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * A quién se puede asignar una orden
         * @description Técnicos, responsables y administradores activos. Para quien planifica.
         */
        get: operations["getAsignables"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entrar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Entrar
         * @description Con 5 fallos seguidos para un email (o 30 desde una conexión) en 15 minutos, responde 429.
         */
        post: operations["postEntrar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/estado-inicial": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** ¿Falta crear la primera cuenta? */
        get: operations["getEstadoInicial"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/indicadores/pareto": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Diagrama de Pareto de las averías */
        get: operations["getIndicadoresPareto"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/indicadores/resumen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * MTBF, MTTR, disponibilidad y proporción de preventivo
         * @description Definiciones de la UNE-EN 13306 (ver features/indicadores/domain/kpi.ts).
         */
        get: operations["getIndicadoresResumen"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Órdenes de trabajo
         * @description Quien no puede ver todas, solo ve las que ha pedido o tiene asignadas.
         */
        get: operations["getOrdenes"];
        put?: never;
        /**
         * Avisar de una avería o crear una orden
         * @description Quien solo puede avisar crea un aviso. Quien planifica la crea ya aprobada y puede asignarla.
         */
        post: operations["postOrdenes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una orden, con su historial y lo que puedo hacer con ella */
        get: operations["getOrdenesById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/acciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cambiar el estado de una orden
         * @description «asignar» necesita asignado_id. «terminar» necesita el cierre; en las correctivas, con los códigos de la taxonomía.
         */
        post: operations["postOrdenesByIdAcciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/planes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Todos los planes, con cuándo tocan */
        get: operations["getPlanes"];
        put?: never;
        /**
         * Crear un plan
         * @description Responsables y administradores.
         */
        post: operations["postPlanes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/planes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar un plan
         * @description Responsables y administradores.
         */
        put: operations["putPlanesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/planes/generar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Generar ya las órdenes de los planes que tocan
         * @description Lo mismo que hace la tarea programada cada hora.
         */
        post: operations["postPlanesGenerar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/primera-cuenta": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Crear el primer administrador
         * @description Solo funciona con la base de datos vacía. Abre la sesión.
         */
        post: operations["postPrimeraCuenta"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/salir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Salir */
        post: operations["postSalir"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/salud": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** El servidor responde */
        get: operations["getSalud"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/taxonomia": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** La taxonomía completa */
        get: operations["getTaxonomia"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Todas las personas
         * @description Administradores.
         */
        get: operations["getUsuarios"];
        put?: never;
        /**
         * Dar de alta a una persona
         * @description Administradores. La contraseña es temporal: la persona la cambia al entrar.
         */
        post: operations["postUsuarios"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Cambiar nombre, rol, especialidad o dar de baja
         * @description Administradores. Nadie se quita a sí mismo el rol de administrador ni se desactiva.
         */
        patch: operations["patchUsuariosById"];
        trace?: never;
    };
    "/api/ver-como": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ver el programa como otra persona
         * @description Administradores. Solo lectura hasta salir de la vista.
         */
        post: operations["postVerComo"];
        /** Salir de la vista de usuario */
        delete: operations["deleteVerComo"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/yo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Quién soy y qué puedo hacer */
        get: operations["getYo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/yo/contrasena": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cambiar mi contraseña
         * @description Con la contraseña temporal no se pide la actual.
         */
        post: operations["postYoContrasena"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        Activo: {
            anio: number | null;
            clase: string | null;
            clase_id: number | null;
            /** @description Lo que va en la etiqueta QR */
            codigo: string;
            /** @enum {string} */
            criticidad: "A" | "B" | "C";
            /** @enum {string} */
            estado: "servicio" | "parada" | "baja";
            fabricante: string;
            /** @description Horas de funcionamiento acumuladas */
            horas_uso: number;
            id: number;
            modelo: string;
            nombre: string;
            notas: string;
            ordenes_abiertas: number;
            ubicacion: string;
        };
        ActivoEntrada: {
            anio?: number | null;
            clase_id?: number | null;
            codigo: string;
            /** @enum {string} */
            criticidad?: "A" | "B" | "C";
            /** @enum {string} */
            estado?: "servicio" | "parada" | "baja";
            fabricante?: string;
            modelo?: string;
            nombre: string;
            notas?: string;
            ubicacion?: string;
        };
        /** @description Respuesta de cualquier ruta cuando algo falla (shared/errors.ts). */
        ApiError: {
            error: string;
        };
        /**
         * @description '' si el rol no lleva especialidad.
         * @enum {string}
         */
        Especialidad: "mecanica" | "electrica" | "automatizacion" | "neumatica_hidraulica" | "lubricacion" | "general" | "";
        /** @description Respuesta de las rutas que crean algo: su id. */
        Id: {
            id: number;
        };
        /** @description Respuesta de las rutas que solo confirman que se ha hecho. */
        Ok: {
            /** @constant */
            ok: true;
        };
        Orden: {
            activo_codigo: string;
            activo_id: number;
            activo_nombre: string;
            asignado: string | null;
            asignado_id: number | null;
            causa: string | null;
            coste_materiales: number | null;
            creada: string;
            descripcion: string;
            deteccion: string | null;
            elemento_id: number | null;
            especialidad: string;
            /** @enum {string} */
            estado: "aviso" | "pendiente" | "asignada" | "en_curso" | "en_espera" | "terminada" | "cerrada" | "cancelada";
            fin: string | null;
            horas_parada: number | null;
            horas_trabajo: number | null;
            /** @description Horas de uso de la máquina cuando se avisó de la avería */
            horas_uso_fallo: number | null;
            id: number;
            inicio: string | null;
            mecanismo: string | null;
            modo: string | null;
            plan_id: number | null;
            prioridad: number;
            solicitante: string | null;
            solicitante_id: number | null;
            /** @enum {string} */
            tipo: "correctiva" | "preventiva" | "mejora";
            titulo: string;
            trabajo_realizado: string;
        };
        Persona: {
            /** @enum {integer} */
            activo: 0 | 1;
            email: string;
            especialidad: components["schemas"]["Especialidad"];
            id: number;
            nombre: string;
            rol: components["schemas"]["Rol"];
            ultima_conexion: string | null;
        };
        Plan: {
            /** @enum {integer} */
            activo: 0 | 1;
            activo_codigo: string;
            activo_id: number;
            activo_nombre: string;
            especialidad: string;
            /** @enum {string} */
            frecuencia_tipo: "dias" | "horas";
            frecuencia_valor: number;
            horas_uso: number;
            id: number;
            instrucciones: string;
            proxima_fecha: string | null;
            proximas_horas: number | null;
            titulo: string;
            ultima_fecha: string;
            ultimas_horas: number;
            vencido: boolean;
        };
        PlanEntrada: {
            activo?: boolean;
            especialidad?: string;
            /** @enum {string} */
            frecuencia_tipo: "dias" | "horas";
            frecuencia_valor: number;
            instrucciones?: string;
            titulo: string;
            /** Format: date */
            ultima_fecha?: string;
            ultimas_horas?: number;
        };
        /**
         * @description Ver features/usuarios/domain/roles.ts.
         * @enum {string}
         */
        Rol: "administrador" | "responsable" | "tecnico" | "operador" | "consulta";
        /** @description La persona que ha entrado, con la lista de lo que puede hacer. */
        Yo: {
            /** @enum {integer} */
            debe_cambiar_contrasena: 0 | 1;
            email: string;
            especialidad: components["schemas"]["Especialidad"];
            id: number;
            nombre: string;
            permisos: ("usuarios.gestionar" | "ajustes.gestionar" | "activos.ver" | "activos.editar" | "uso.registrar" | "ordenes.ver_todas" | "ordenes.avisar" | "ordenes.planificar" | "ordenes.ejecutar" | "preventivo.ver" | "preventivo.gestionar" | "taxonomia.ver" | "indicadores.ver")[];
            rol: components["schemas"]["Rol"];
            rol_nombre: string;
            /** @description En la «vista de usuario», el administrador que mira. */
            viendo_por: {
                id: number;
                nombre: string;
            } | null;
        };
    };
    responses: {
        /** @description Algo ha fallado (código 4xx o 5xx) */
        Error: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ApiError"];
            };
        };
    };
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getAcerca: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        codigo_fuente: string | null;
                        nombre_taller: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getActivos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Activo"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postActivos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ActivoEntrada"];
            };
        };
        responses: {
            /** @description Creado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Id"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getActivosById: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Activo"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putActivosById: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ActivoEntrada"];
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postActivosByIdUso: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** Format: date */
                    fecha?: string;
                    horas: number;
                    /** @description Práctica o trabajo hecho */
                    trabajo?: string;
                };
            };
        };
        responses: {
            /** @description Apuntado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getActivosCodigoByCodigo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Activo"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAjustes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        codigo_fuente: string;
                        nombre_taller: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAjustes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Empieza por https:// o '' */
                    codigo_fuente?: string;
                    nombre_taller?: string;
                };
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAsignables: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        especialidad: components["schemas"]["Especialidad"];
                        id: number;
                        nombre: string;
                        rol: components["schemas"]["Rol"];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postEntrar: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    email: string;
                    password: string;
                };
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getEstadoInicial: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        necesitaPrimeraCuenta: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIndicadoresPareto: {
        parameters: {
            query?: {
                /** @description Solo esta máquina */
                activo_id?: number;
                /** @description Por defecto, 365 días antes de «hasta» */
                desde?: string;
                dimension?: "activo" | "clase" | "elemento" | "modo" | "mecanismo" | "causa";
                /** @description Por defecto, hoy */
                hasta?: string;
                medida?: "numero" | "horas_parada" | "coste";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        activoId: number | null;
                        barras: {
                            acumulado: number;
                            clave: string;
                            porcentaje: number;
                            valor: number;
                        }[];
                        desde: string;
                        dimension: string;
                        hasta: string;
                        medida: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIndicadoresResumen: {
        parameters: {
            query?: {
                /** @description Solo esta máquina */
                activo_id?: number;
                /** @description Por defecto, 365 días antes de «hasta» */
                desde?: string;
                /** @description Por defecto, hoy */
                hasta?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        activoId: number | null;
                        desde: string;
                        disponibilidad: number | null;
                        fallos: number;
                        hasta: string;
                        horas_funcionamiento: number;
                        horas_parada: number;
                        mtbf: number | null;
                        mttr: number | null;
                        porcentaje_preventivo: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrdenes: {
        parameters: {
            query?: {
                activo_id?: number;
                estado?: "aviso" | "pendiente" | "asignada" | "en_curso" | "en_espera" | "terminada" | "cerrada" | "cancelada" | "abiertas";
                /** @description Solo las mías */
                mias?: "1";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Orden"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrdenes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id: number;
                    asignado_id?: number;
                    descripcion?: string;
                    especialidad?: string;
                    prioridad?: number;
                    /** @enum {string} */
                    tipo?: "correctiva" | "preventiva" | "mejora";
                    titulo: string;
                };
            };
        };
        responses: {
            /** @description Creada */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Id"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrdenesById: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Orden"] & {
                        acciones: ("aprobar" | "rechazar" | "asignar" | "iniciar" | "pausar" | "reanudar" | "terminar" | "cerrar" | "reabrir" | "cancelar")[];
                        historial: {
                            a: string;
                            comentario: string;
                            creado: string;
                            de: string | null;
                            usuario: string | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrdenesByIdAcciones: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    accion: "aprobar" | "rechazar" | "asignar" | "iniciar" | "pausar" | "reanudar" | "terminar" | "cerrar" | "reabrir" | "cancelar";
                    asignado_id?: number;
                    causa?: string;
                    comentario?: string;
                    coste_materiales?: number;
                    deteccion?: string;
                    elemento_id?: number;
                    horas_parada?: number;
                    horas_trabajo?: number;
                    mecanismo?: string;
                    modo?: string;
                    trabajo_realizado?: string;
                };
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {string} */
                        estado: "aviso" | "pendiente" | "asignada" | "en_curso" | "en_espera" | "terminada" | "cerrada" | "cancelada";
                        /** @constant */
                        ok: true;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getPlanes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Plan"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postPlanes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlanEntrada"] & {
                    activo_id: number;
                };
            };
        };
        responses: {
            /** @description Creado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Id"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putPlanesById: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlanEntrada"];
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postPlanesGenerar: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        creadas: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postPrimeraCuenta: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    email: string;
                    nombre: string;
                    password: string;
                };
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSalir: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSalud: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getTaxonomia: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        causas: {
                            codigo: string;
                            grupo: string;
                            nombre: string;
                        }[];
                        clases: {
                            codigo: string;
                            id: number;
                            nombre: string;
                            subunidades: {
                                codigo: string;
                                elementos: {
                                    codigo: string;
                                    id: number;
                                    mecanismo_esperado: string | null;
                                    nombre: string;
                                }[];
                                id: number;
                                nombre: string;
                            }[];
                        }[];
                        deteccion: {
                            codigo: string;
                            nombre: string;
                        }[];
                        mecanismos: {
                            codigo: string;
                            grupo: string;
                            nombre: string;
                        }[];
                        modos: {
                            codigo: string;
                            nombre: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getUsuarios: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Persona"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postUsuarios: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    email: string;
                    especialidad?: components["schemas"]["Especialidad"];
                    nombre: string;
                    password: string;
                    rol: components["schemas"]["Rol"];
                };
            };
        };
        responses: {
            /** @description Creada */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Id"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    patchUsuariosById: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo?: boolean;
                    especialidad?: components["schemas"]["Especialidad"];
                    nombre?: string;
                    rol?: components["schemas"]["Rol"];
                };
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postVerComo: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    usuario_id: number;
                };
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deleteVerComo: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getYo: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Yo"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postYoContrasena: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    actual?: string;
                    password: string;
                };
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
}
