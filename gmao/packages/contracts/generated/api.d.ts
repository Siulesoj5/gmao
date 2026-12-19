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
    "/api/almacen/almacenes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los almacenes, con cuántos artículos tienen y su valor */
        get: operations["getAlmacenAlmacenes"];
        put?: never;
        /**
         * Añadir un almacén
         * @description Administradores.
         */
        post: operations["postAlmacenAlmacenes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/almacenes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar un almacén o darlo de baja
         * @description Administradores.
         */
        put: operations["putAlmacenAlmacenesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/movimientos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los últimos movimientos */
        get: operations["getAlmacenMovimientos"];
        put?: never;
        /**
         * Entrada sin pedido o ajuste de inventario
         * @description Responsables y administradores. En el ajuste, cantidad es lo contado en ese almacén.
         */
        post: operations["postAlmacenMovimientos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/pedidos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los pedidos a proveedores */
        get: operations["getAlmacenPedidos"];
        put?: never;
        /**
         * Crear un pedido (en borrador)
         * @description Responsables y administradores.
         */
        post: operations["postAlmacenPedidos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/pedidos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un pedido con sus líneas */
        get: operations["getAlmacenPedidosById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/pedidos/{id}/acciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Enviar o cancelar un pedido */
        post: operations["postAlmacenPedidosByIdAcciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/pedidos/{id}/recepcion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recibir un pedido (todo o en parte)
         * @description Lo recibido entra en el almacén elegido y recalcula el precio medio.
         */
        post: operations["postAlmacenPedidosByIdRecepcion"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/repuestos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los repuestos con sus existencias y si hay que pedirlos */
        get: operations["getAlmacenRepuestos"];
        put?: never;
        /**
         * Dar de alta un repuesto
         * @description Responsables y administradores.
         */
        post: operations["postAlmacenRepuestos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/repuestos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un repuesto con existencias por almacén, movimientos, máquinas y consumo */
        get: operations["getAlmacenRepuestosById"];
        /**
         * Cambiar un repuesto
         * @description Responsables y administradores. El precio medio lo calculan las entradas.
         */
        put: operations["putAlmacenRepuestosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/repuestos/{id}/maquinas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Las máquinas en las que va el repuesto */
        put: operations["putAlmacenRepuestosByIdMaquinas"];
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
    "/api/averias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Historial de averías con filtros
         * @description Correctivas no rechazadas, con el tiempo entre fallos de su máquina y si son repetitivas.
         */
        get: operations["getAverias"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/correctivo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Panel del correctivo: lo abierto, tiempos de 12 meses y averías repetitivas */
        get: operations["getCorrectivo"];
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
    "/api/maestros/{lista}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una tabla maestra, con cuántas veces se usa cada código */
        get: operations["getMaestrosByLista"];
        put?: never;
        /**
         * Añadir un código
         * @description Administradores.
         */
        post: operations["postMaestrosByLista"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/{codigo}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar el nombre o el dato de más de un código, o darlo de baja
         * @description Administradores. El código no cambia.
         */
        put: operations["putMaestrosByListaByCodigo"];
        post?: never;
        /**
         * Borrar un código que no se ha usado nunca
         * @description Administradores. Si se usa, responde 409: hay que darlo de baja.
         */
        delete: operations["deleteMaestrosByListaByCodigo"];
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
    "/api/ordenes/{id}/materiales": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Sacar repuestos del almacén para la orden, o devolverlos
         * @description Quien ejecuta la orden, mientras está asignada o en curso. Salen al precio medio del repuesto.
         */
        post: operations["postOrdenesByIdMateriales"];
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
         * Generar ya las órdenes preventivas que tocan
         * @description Lo mismo que hace la tarea programada cada hora: planes sistemáticos y puntos de medida.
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
    "/api/proveedores": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Todos los proveedores */
        get: operations["getProveedores"];
        put?: never;
        /**
         * Dar de alta un proveedor
         * @description Administradores.
         */
        post: operations["postProveedores"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proveedores/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un proveedor con sus estadísticas */
        get: operations["getProveedoresById"];
        /**
         * Cambiar un proveedor
         * @description Administradores.
         */
        put: operations["putProveedoresById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/puntos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Puntos de medida del mantenimiento basado en la condición, con su estado */
        get: operations["getPuntos"];
        put?: never;
        /**
         * Crear un punto de medida
         * @description Responsables y administradores.
         */
        post: operations["postPuntos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/puntos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un punto de medida con sus medidas y la recta de tendencia */
        get: operations["getPuntosById"];
        /** Cambiar un punto de medida */
        put: operations["putPuntosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/puntos/{id}/lecturas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Apuntar una medida
         * @description Si pasa de la alarma o la tendencia llega pronto a ella, genera en el momento la orden condicional o predictiva.
         */
        post: operations["postPuntosByIdLecturas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/puntos/{id}/lecturas/{lectura}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Borrar una medida mal apuntada */
        delete: operations["deletePuntosByIdLecturasByLectura"];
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
        /** El maestro de codificación de averías completo (también lo dado de baja, con activo = 0) */
        get: operations["getTaxonomia"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/taxonomia/clases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Añadir una clase de equipo
         * @description Administradores.
         */
        post: operations["postTaxonomiaClases"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/taxonomia/clases/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar una clase de equipo o darlo de baja
         * @description Administradores.
         */
        put: operations["putTaxonomiaClasesById"];
        post?: never;
        /**
         * Borrar una clase de equipo si no se ha usado nunca
         * @description Administradores. Si se ha usado, responde 409: hay que darlo de baja.
         */
        delete: operations["deleteTaxonomiaClasesById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/taxonomia/elementos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Añadir un elemento mantenible
         * @description Administradores.
         */
        post: operations["postTaxonomiaElementos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/taxonomia/elementos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar un elemento mantenible o darlo de baja
         * @description Administradores.
         */
        put: operations["putTaxonomiaElementosById"];
        post?: never;
        /**
         * Borrar un elemento mantenible si no se ha usado nunca
         * @description Administradores. Si se ha usado, responde 409: hay que darlo de baja.
         */
        delete: operations["deleteTaxonomiaElementosById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/taxonomia/subunidades": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Añadir una subunidad
         * @description Administradores.
         */
        post: operations["postTaxonomiaSubunidades"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/taxonomia/subunidades/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar una subunidad o darlo de baja
         * @description Administradores.
         */
        put: operations["putTaxonomiaSubunidadesById"];
        post?: never;
        /**
         * Borrar una subunidad si no se ha usado nunca
         * @description Administradores. Si se ha usado, responde 409: hay que darlo de baja.
         */
        delete: operations["deleteTaxonomiaSubunidadesById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ubicaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Todas las ubicaciones, con su ruta y cuántas máquinas tienen */
        get: operations["getUbicaciones"];
        put?: never;
        /**
         * Añadir una ubicación
         * @description Administradores. No se repite el nombre en el mismo sitio (sin mirar tildes ni mayúsculas).
         */
        post: operations["postUbicaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ubicaciones/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar una ubicación o darla de baja
         * @description Administradores.
         */
        put: operations["putUbicacionesById"];
        post?: never;
        /**
         * Borrar una ubicación vacía
         * @description Administradores. Si tiene máquinas, almacenes u otras ubicaciones dentro, responde 409.
         */
        delete: operations["deleteUbicacionesById"];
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
         * Cambiar los datos, el rol, la especialidad o los parámetros de una persona, o darla de baja
         * @description Administradores. Nadie se quita a sí mismo el rol de administrador ni se desactiva.
         */
        patch: operations["patchUsuariosById"];
        trace?: never;
    };
    "/api/usuarios/{id}/contrasena": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Poner una contraseña temporal
         * @description Administradores. La persona tendrá que cambiarla al entrar; se cierran sus sesiones.
         */
        post: operations["postUsuariosByIdContrasena"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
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
            /** Format: date */
            fecha_puesta_servicio: string | null;
            /** Format: date */
            garantia_hasta: string | null;
            /** @description Horas de funcionamiento acumuladas */
            horas_uso: number;
            id: number;
            modelo: string;
            nombre: string;
            notas: string;
            /** @description Solo en el GMAO del taller; nunca se envía a la base global */
            numero_serie: string;
            ordenes_abiertas: number;
            proveedor: string | null;
            /** @description Servicio técnico habitual */
            proveedor_id: number | null;
            /** @description Ruta completa de la ubicación («Nave 1 › Torneado») */
            ubicacion: string;
            ubicacion_id: number | null;
            /** @description Euros que costaría una nueva equivalente */
            valor_reposicion: number | null;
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
            /** Format: date */
            fecha_puesta_servicio?: string | null;
            /** Format: date */
            garantia_hasta?: string | null;
            modelo?: string;
            nombre: string;
            notas?: string;
            /** @description Solo en el GMAO del taller; nunca se envía a la base global */
            numero_serie?: string;
            /** @description Servicio técnico habitual */
            proveedor_id?: number | null;
            ubicacion_id?: number | null;
            /** @description Euros que costaría una nueva equivalente */
            valor_reposicion?: number | null;
        };
        /** @description Respuesta de cualquier ruta cuando algo falla (shared/errors.ts). */
        ApiError: {
            error: string;
        };
        /** @description Código de la tabla maestra de especialidades, o '' si el rol no lleva. */
        Especialidad: string;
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
            coste_externo: number | null;
            coste_materiales: number | null;
            /** @description Repuestos sacados del almacén, en euros */
            coste_repuestos: number;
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
            /**
             * @description UNE-EN 13306:2018: correctivo inmediato o diferido; preventivo sistemático, condicional o predictivo
             * @enum {string}
             */
            modalidad: "inmediato" | "diferido" | "sistematico" | "condicional" | "predictivo" | "";
            modo: string | null;
            plan_id: number | null;
            prioridad: number;
            proveedor: string | null;
            proveedor_id: number | null;
            /** @description Punto de medida que generó la orden condicional o predictiva */
            punto_id: number | null;
            solicitante: string | null;
            solicitante_id: number | null;
            /** @enum {string} */
            tipo: "correctiva" | "preventiva" | "mejora";
            titulo: string;
            trabajo_realizado: string;
        };
        /**
         * @description Lo que puede hacer una persona (ver features/usuarios/domain/roles.ts).
         * @enum {string}
         */
        Permiso: "usuarios.gestionar" | "ajustes.gestionar" | "activos.ver" | "activos.editar" | "uso.registrar" | "ordenes.ver_todas" | "ordenes.avisar" | "ordenes.planificar" | "ordenes.ejecutar" | "preventivo.ver" | "preventivo.gestionar" | "taxonomia.ver" | "indicadores.ver" | "maestros.gestionar" | "proveedores.ver" | "almacen.ver" | "almacen.consumir" | "almacen.gestionar" | "preventivo.medir";
        Persona: {
            /** @enum {integer} */
            activo: 0 | 1;
            /** @description Euros por hora de trabajo */
            coste_hora: number | null;
            email: string;
            especialidad: components["schemas"]["Especialidad"];
            id: number;
            nombre: string;
            notas: string;
            puesto: string;
            rol: components["schemas"]["Rol"];
            telefono: string;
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
        Proveedor: {
            /** @enum {integer} */
            activo: 0 | 1;
            codigo: string;
            contacto: string;
            direccion: string;
            email: string;
            /** @enum {integer} */
            homologado: 0 | 1;
            id: number;
            intervenciones: number;
            nif: string;
            nombre: string;
            notas: string;
            pedidos: number;
            /** @description Plazo de entrega pactado */
            plazo_entrega_dias: number | null;
            repuestos: number;
            telefono: string;
            /** @enum {string} */
            tipo: "repuestos" | "servicio_tecnico" | "fabricante" | "subcontrata" | "otros";
            web: string;
        };
        PuntoMedida: {
            /** @enum {integer} */
            activo: 0 | 1;
            activo_codigo: string;
            activo_id: number;
            activo_nombre: string;
            antelacion_dias: number;
            elemento: string | null;
            elemento_id: number | null;
            especialidad: string;
            /** @description Cuándo llegará a la alarma según la tendencia */
            fecha_alarma_prevista: string | null;
            frecuencia_dias: number;
            id: number;
            instrucciones: string;
            magnitud: string;
            magnitud_nombre: string;
            /** @enum {string} */
            nivel: "sin_datos" | "normal" | "alerta" | "alarma";
            nombre: string;
            orden_abierta: number | null;
            /** @description Cambio de la medida por día según la tendencia */
            pendiente_dia: number | null;
            proxima_medida: string | null;
            /** @enum {string} */
            sentido: "sube" | "baja";
            toca_medir: boolean;
            ultima_fecha: string | null;
            ultimo_valor: number | null;
            unidad: string;
            valor_alarma: number;
            valor_alerta: number | null;
        };
        Repuesto: {
            a_pedir: boolean;
            /** @enum {integer} */
            activo: 0 | 1;
            cantidad_sugerida: number;
            codigo: string;
            /** @enum {integer} */
            critico: 0 | 1;
            descripcion: string;
            existencias: number;
            fabricante: string;
            familia: string | null;
            familia_nombre: string | null;
            id: number;
            notas: string;
            /** @description Precio medio ponderado, en euros */
            precio: number;
            proveedor: string | null;
            proveedor_id: number | null;
            punto_efectivo: number;
            punto_pedido: number | null;
            referencia_fabricante: string;
            referencia_proveedor: string;
            stock_maximo: number | null;
            stock_minimo: number;
            unidad: string;
            valor: number;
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
            permisos: components["schemas"]["Permiso"][];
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
    getAlmacenAlmacenes: {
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
                        /** @enum {integer} */
                        activo: 0 | 1;
                        articulos: number;
                        codigo: string;
                        id: number;
                        nombre: string;
                        ubicacion: string | null;
                        ubicacion_id: number | null;
                        valor: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenAlmacenes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo?: boolean;
                    codigo: string;
                    nombre: string;
                    ubicacion_id?: number | null;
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
    putAlmacenAlmacenesById: {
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
                    codigo: string;
                    nombre: string;
                    ubicacion_id?: number | null;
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
    getAlmacenMovimientos: {
        parameters: {
            query?: {
                orden_id?: number;
                repuesto_id?: number;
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
                        almacen: string;
                        almacen_id: number;
                        cantidad: number;
                        comentario: string;
                        creado: string;
                        id: number;
                        orden_id: number | null;
                        pedido_id: number | null;
                        precio: number;
                        repuesto: string;
                        repuesto_codigo: string;
                        repuesto_id: number;
                        /** @enum {string} */
                        tipo: "entrada" | "salida" | "devolucion" | "ajuste";
                        unidad: string;
                        usuario: string | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenMovimientos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    almacen_id: number;
                    cantidad: number;
                    comentario?: string;
                    hueco?: string;
                    precio?: number;
                    repuesto_id: number;
                    /** @enum {string} */
                    tipo: "entrada" | "ajuste";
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
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAlmacenPedidos: {
        parameters: {
            query?: {
                proveedor_id?: number;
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
                        creado: string;
                        creado_por: string | null;
                        /** @enum {string} */
                        estado: "borrador" | "pedido" | "parcial" | "recibido" | "cancelado";
                        fecha_pedido: string | null;
                        fecha_prevista: string | null;
                        fecha_recepcion: string | null;
                        id: number;
                        importe: number;
                        incidencia: string;
                        notas: string;
                        proveedor: string;
                        proveedor_id: number;
                        referencia: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenPedidos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** Format: date */
                    fecha_prevista?: string | null;
                    lineas: {
                        cantidad: number;
                        precio?: number;
                        repuesto_id: number;
                    }[];
                    notas?: string;
                    proveedor_id: number;
                    referencia?: string;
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
    getAlmacenPedidosById: {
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
                    "application/json": {
                        creado: string;
                        creado_por: string | null;
                        /** @enum {string} */
                        estado: "borrador" | "pedido" | "parcial" | "recibido" | "cancelado";
                        fecha_pedido: string | null;
                        fecha_prevista: string | null;
                        fecha_recepcion: string | null;
                        id: number;
                        importe: number;
                        incidencia: string;
                        notas: string;
                        proveedor: string;
                        proveedor_id: number;
                        referencia: string;
                    } & {
                        lineas: {
                            cantidad: number;
                            id: number;
                            precio: number;
                            recibida: number;
                            repuesto: string;
                            repuesto_codigo: string;
                            repuesto_id: number;
                            unidad: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenPedidosByIdAcciones: {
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
                    accion: "enviar" | "cancelar";
                    /** Format: date */
                    fecha?: string;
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
    postAlmacenPedidosByIdRecepcion: {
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
                    almacen_id: number;
                    /** Format: date */
                    fecha?: string;
                    incidencia?: string;
                    lineas: {
                        cantidad: number;
                        linea_id: number;
                    }[];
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
                        estado: "parcial" | "recibido";
                        /** @constant */
                        ok: true;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAlmacenRepuestos: {
        parameters: {
            query?: {
                /** @description Solo los que hay que pedir */
                a_pedir?: "1";
                /** @description Solo los de esta máquina */
                activo_id?: number;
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
                    "application/json": components["schemas"]["Repuesto"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenRepuestos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo?: boolean;
                    codigo: string;
                    critico?: boolean;
                    descripcion: string;
                    fabricante?: string;
                    familia?: string | null;
                    notas?: string;
                    /** @description Solo al dar de alta */
                    precio?: number;
                    proveedor_id?: number | null;
                    punto_pedido?: number | null;
                    referencia_fabricante?: string;
                    referencia_proveedor?: string;
                    stock_maximo?: number | null;
                    stock_minimo?: number;
                    unidad?: string;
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
    getAlmacenRepuestosById: {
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
                    "application/json": components["schemas"]["Repuesto"] & {
                        consumo_12_meses: number;
                        maquinas: {
                            activo_id: number;
                            cantidad: number;
                            codigo: string;
                            nombre: string;
                        }[];
                        movimientos: {
                            almacen: string;
                            almacen_id: number;
                            cantidad: number;
                            comentario: string;
                            creado: string;
                            id: number;
                            orden_id: number | null;
                            pedido_id: number | null;
                            precio: number;
                            repuesto: string;
                            repuesto_codigo: string;
                            repuesto_id: number;
                            /** @enum {string} */
                            tipo: "entrada" | "salida" | "devolucion" | "ajuste";
                            unidad: string;
                            usuario: string | null;
                        }[];
                        plazo_entrega_dias: number | null;
                        por_almacen: {
                            almacen: string;
                            almacen_codigo: string;
                            almacen_id: number;
                            cantidad: number;
                            hueco: string;
                        }[];
                        /** @description Consumo diario × plazo del proveedor + stock mínimo */
                        punto_pedido_sugerido: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAlmacenRepuestosById: {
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
                    codigo: string;
                    critico?: boolean;
                    descripcion: string;
                    fabricante?: string;
                    familia?: string | null;
                    notas?: string;
                    /** @description Solo al dar de alta */
                    precio?: number;
                    proveedor_id?: number | null;
                    punto_pedido?: number | null;
                    referencia_fabricante?: string;
                    referencia_proveedor?: string;
                    stock_maximo?: number | null;
                    stock_minimo?: number;
                    unidad?: string;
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
    putAlmacenRepuestosByIdMaquinas: {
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
                    maquinas: {
                        activo_id: number;
                        cantidad?: number;
                    }[];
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
    getAverias: {
        parameters: {
            query?: {
                activo_id?: number;
                causa?: string;
                clase_id?: number;
                desde?: string;
                elemento_id?: number;
                hasta?: string;
                modo?: string;
                /** @description Texto a buscar */
                q?: string;
                /** @description Solo las repetitivas */
                repetitivas?: "1";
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
                        filas: {
                            activo_codigo: string;
                            activo_id: number;
                            activo_nombre: string;
                            asignado: string | null;
                            causa: string | null;
                            causa_nombre: string | null;
                            clase: string | null;
                            coste_externo: number | null;
                            coste_mano_obra: number | null;
                            coste_materiales: number | null;
                            coste_total: number;
                            creada: string;
                            deteccion: string | null;
                            deteccion_nombre: string | null;
                            elemento: string | null;
                            elemento_id: number | null;
                            estado: string;
                            fin: string | null;
                            horas_parada: number | null;
                            horas_trabajo: number | null;
                            horas_uso_fallo: number | null;
                            id: number;
                            inicio: string | null;
                            mecanismo: string | null;
                            mecanismo_nombre: string | null;
                            modalidad: string;
                            modo: string | null;
                            modo_nombre: string | null;
                            prioridad: number;
                            proveedor: string | null;
                            repetitiva: boolean;
                            /** @description Horas de uso desde la avería anterior de la máquina */
                            tbf_horas: number | null;
                            titulo: string;
                            trabajo_realizado: string;
                        }[];
                        resumen: {
                            averias: number;
                            coste_total: number;
                            horas_parada: number;
                            parada_media_horas: number | null;
                            repetitivas: number;
                            tbf_medio_horas: number | null;
                        };
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getCorrectivo: {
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
                        abiertas: {
                            activo_codigo: string;
                            activo_estado: string;
                            activo_id: number;
                            activo_nombre: string;
                            asignado: string | null;
                            creada: string;
                            criticidad: string;
                            dias_abierta: number;
                            estado: string;
                            id: number;
                            modalidad: string;
                            prioridad: number;
                            titulo: string;
                        }[];
                        por_estado: {
                            [key: string]: number;
                        };
                        repetitivas: {
                            activo_codigo: string;
                            activo_id: number;
                            averias: number;
                            elemento: string;
                            elemento_id: number;
                            ultima: string;
                        }[];
                        ultimos_12_meses: {
                            averias: number;
                            coste: number;
                            diferidas: number;
                            /** @description Media de horas entre el aviso y el inicio de la reparación */
                            horas_hasta_empezar: number | null;
                            horas_parada: number;
                            inmediatas: number;
                            parada_media_horas: number | null;
                        };
                    };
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
    getMaestrosByLista: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lista: "especialidades" | "familias" | "magnitudes" | "modos" | "mecanismos" | "causas" | "deteccion";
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
                    "application/json": {
                        /** @description Nombre del dato de más de cada fila (grupo, unidad…), o null */
                        detalle: string | null;
                        filas: {
                            /** @enum {integer} */
                            activo: 0 | 1;
                            codigo: string;
                            detalle: string | null;
                            nombre: string;
                            usos: number;
                        }[];
                        nombre: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postMaestrosByLista: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lista: "especialidades" | "familias" | "magnitudes" | "modos" | "mecanismos" | "causas" | "deteccion";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    codigo: string;
                    detalle?: string;
                    nombre: string;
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
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putMaestrosByListaByCodigo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                lista: "especialidades" | "familias" | "magnitudes" | "modos" | "mecanismos" | "causas" | "deteccion";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo?: boolean;
                    detalle?: string;
                    nombre: string;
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
    deleteMaestrosByListaByCodigo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                lista: "especialidades" | "familias" | "magnitudes" | "modos" | "mecanismos" | "causas" | "deteccion";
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
                    "application/json": components["schemas"]["Ok"];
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
                tipo?: "correctiva" | "preventiva" | "mejora";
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
                    /**
                     * @description UNE-EN 13306:2018: correctivo inmediato o diferido; preventivo sistemático, condicional o predictivo
                     * @enum {string}
                     */
                    modalidad?: "inmediato" | "diferido" | "sistematico" | "condicional" | "predictivo" | "";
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
                        materiales: {
                            almacen: string;
                            almacen_id: number;
                            cantidad: number;
                            codigo: string;
                            coste: number;
                            descripcion: string;
                            repuesto_id: number;
                            unidad: string;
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
                    coste_externo?: number;
                    /** @description Otros materiales, no sacados del almacén (los repuestos del almacén se suman solos) */
                    coste_materiales?: number;
                    deteccion?: string;
                    elemento_id?: number;
                    horas_parada?: number;
                    horas_trabajo?: number;
                    mecanismo?: string;
                    modo?: string;
                    proveedor_id?: number;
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
    postOrdenesByIdMateriales: {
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
                    almacen_id: number;
                    cantidad: number;
                    comentario?: string;
                    devolver?: boolean;
                    repuesto_id: number;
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
                    "application/json": components["schemas"]["Ok"];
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
                        condicionales: number;
                        creadas: number;
                        sistematicas: number;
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
    getProveedores: {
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
                    "application/json": components["schemas"]["Proveedor"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postProveedores: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo?: boolean;
                    codigo: string;
                    contacto?: string;
                    direccion?: string;
                    email?: string;
                    homologado?: boolean;
                    nif?: string;
                    nombre: string;
                    notas?: string;
                    /** @description Plazo de entrega pactado */
                    plazo_entrega_dias?: number | null;
                    telefono?: string;
                    /** @enum {string} */
                    tipo?: "repuestos" | "servicio_tecnico" | "fabricante" | "subcontrata" | "otros";
                    web?: string;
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
    getProveedoresById: {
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
                    "application/json": components["schemas"]["Proveedor"] & {
                        estadisticas: {
                            a_tiempo_pct: number | null;
                            consumo_repuestos_12_meses: number;
                            coste_intervenciones: number;
                            horas_parada_intervenciones: number;
                            importe: number;
                            incidencias_pct: number | null;
                            intervenciones_terminadas: number;
                            pedidos: number;
                            /** @description Días reales entre pedido y recepción */
                            plazo_medio_dias: number | null;
                            recibidos: number;
                            /** @description Averías del mismo elemento en los 30 días siguientes a su trabajo */
                            reincidencias_30_dias: number;
                        };
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putProveedoresById: {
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
                    codigo: string;
                    contacto?: string;
                    direccion?: string;
                    email?: string;
                    homologado?: boolean;
                    nif?: string;
                    nombre: string;
                    notas?: string;
                    /** @description Plazo de entrega pactado */
                    plazo_entrega_dias?: number | null;
                    telefono?: string;
                    /** @enum {string} */
                    tipo?: "repuestos" | "servicio_tecnico" | "fabricante" | "subcontrata" | "otros";
                    web?: string;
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
    getPuntos: {
        parameters: {
            query?: {
                activo_id?: number;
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
                    "application/json": components["schemas"]["PuntoMedida"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postPuntos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo?: boolean;
                    activo_id: number;
                    antelacion_dias?: number;
                    elemento_id?: number | null;
                    especialidad?: string;
                    frecuencia_dias?: number;
                    instrucciones?: string;
                    magnitud: string;
                    nombre: string;
                    /** @enum {string} */
                    sentido?: "sube" | "baja";
                    valor_alarma: number;
                    valor_alerta?: number | null;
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
    getPuntosById: {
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
                    "application/json": components["schemas"]["PuntoMedida"] & {
                        lecturas: {
                            comentario: string;
                            fecha: string;
                            id: number;
                            /** @enum {string} */
                            nivel: "sin_datos" | "normal" | "alerta" | "alarma";
                            usuario: string | null;
                            valor: number;
                        }[];
                        /** @description y = a + b·x, x en días desde origen */
                        tendencia: {
                            a: number;
                            b: number;
                            desde: string;
                            origen: string;
                        } | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putPuntosById: {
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
                    activo_id?: number;
                    antelacion_dias?: number;
                    elemento_id?: number | null;
                    especialidad?: string;
                    frecuencia_dias?: number;
                    instrucciones?: string;
                    magnitud: string;
                    nombre: string;
                    /** @enum {string} */
                    sentido?: "sube" | "baja";
                    valor_alarma: number;
                    valor_alerta?: number | null;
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
    postPuntosByIdLecturas: {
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
                    comentario?: string;
                    /** Format: date */
                    fecha?: string;
                    valor: number;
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
                    "application/json": {
                        /** @enum {string} */
                        nivel: "sin_datos" | "normal" | "alerta" | "alarma";
                        orden_id: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deletePuntosByIdLecturasByLectura: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                lectura: number;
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
                            /** @enum {integer} */
                            activo: 0 | 1;
                            codigo: string;
                            grupo: string;
                            nombre: string;
                        }[];
                        clases: {
                            /** @enum {integer} */
                            activo: 0 | 1;
                            codigo: string;
                            id: number;
                            nombre: string;
                            subunidades: {
                                /** @enum {integer} */
                                activo: 0 | 1;
                                codigo: string;
                                elementos: {
                                    /** @enum {integer} */
                                    activo: 0 | 1;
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
                            /** @enum {integer} */
                            activo: 0 | 1;
                            codigo: string;
                            nombre: string;
                        }[];
                        mecanismos: {
                            /** @enum {integer} */
                            activo: 0 | 1;
                            codigo: string;
                            grupo: string;
                            nombre: string;
                        }[];
                        modos: {
                            /** @enum {integer} */
                            activo: 0 | 1;
                            codigo: string;
                            nombre: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postTaxonomiaClases: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    codigo: string;
                    nombre: string;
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
    putTaxonomiaClasesById: {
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
                    codigo: string;
                    nombre: string;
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
    deleteTaxonomiaClasesById: {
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
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postTaxonomiaElementos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    codigo: string;
                    mecanismo_esperado?: string | null;
                    nombre: string;
                    subunidad_id: number;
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
    putTaxonomiaElementosById: {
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
                    codigo: string;
                    mecanismo_esperado?: string | null;
                    nombre: string;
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
    deleteTaxonomiaElementosById: {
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
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postTaxonomiaSubunidades: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    clase_id: number;
                    codigo: string;
                    nombre: string;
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
    putTaxonomiaSubunidadesById: {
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
                    codigo: string;
                    nombre: string;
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
    deleteTaxonomiaSubunidadesById: {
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
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getUbicaciones: {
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
                        /** @enum {integer} */
                        activo: 0 | 1;
                        activos: number;
                        descripcion: string;
                        id: number;
                        nombre: string;
                        padre_id: number | null;
                        ruta: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postUbicaciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    descripcion?: string;
                    nombre: string;
                    padre_id?: number | null;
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
    putUbicacionesById: {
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
                    descripcion?: string;
                    nombre: string;
                    padre_id?: number | null;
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
    deleteUbicacionesById: {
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
                    "application/json": components["schemas"]["Ok"];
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
                    coste_hora?: number | null;
                    email: string;
                    especialidad?: components["schemas"]["Especialidad"];
                    nombre: string;
                    notas?: string;
                    password: string;
                    puesto?: string;
                    rol: components["schemas"]["Rol"];
                    telefono?: string;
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
                    coste_hora?: number | null;
                    email?: string;
                    especialidad?: components["schemas"]["Especialidad"];
                    nombre?: string;
                    notas?: string;
                    puesto?: string;
                    rol?: components["schemas"]["Rol"];
                    telefono?: string;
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
    postUsuariosByIdContrasena: {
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
