// Generado por scripts/generate-api-types.mjs a partir de packages/contracts. No se edita a mano.

export interface paths {
    "/api/acciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Acciones de mejora */
        get: operations["getAcciones"];
        put?: never;
        /** Encargar una acción de mejora */
        post: operations["postAcciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/acciones/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar una acción
         * @description Quien planifica cambia todo; la persona responsable, solo el estado y la eficacia.
         */
        put: operations["putAccionesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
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
    "/api/activos/{id}/baja": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dar de baja una máquina
         * @description Conserva su historial y para sus planes.
         */
        post: operations["postActivosByIdBaja"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/contador": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cambiar el cuentahoras
         * @description Le han puesto otro o ha vuelto a cero. Las horas de la máquina se conservan.
         */
        post: operations["postActivosByIdContador"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/criticidad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Evaluaciones de criticidad de la máquina
         * @description De la última a la primera, como mucho 20. Cada una con los criterios que valían ese día.
         */
        get: operations["getActivosByIdCriticidad"];
        put?: never;
        /**
         * Evaluar la criticidad de la máquina
         * @description Con los criterios de la organización. Cambia la letra de su ficha.
         */
        post: operations["postActivosByIdCriticidad"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/eventos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * La vida de la máquina
         * @description De lo más reciente a lo más antiguo, como mucho 200.
         */
        get: operations["getActivosByIdEventos"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/habilitaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Habilitaciones que pide la máquina y personas habilitadas para ella
         * @description Sustituye a las que había. Una orden de la máquina solo se asigna a quien las cumple.
         */
        put: operations["putActivosByIdHabilitaciones"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/modelo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Poner los repuestos y los planes de su modelo que aún no tiene
         * @description Responsables y administradores. No cambia los que ya están.
         */
        post: operations["postActivosByIdModelo"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/pendientes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lo que se quedaría a medias al darla de baja
         * @description Órdenes sin acabar, planes en uso y máquinas que forman parte de ella.
         */
        get: operations["getActivosByIdPendientes"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/piezas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Árbol de piezas
         * @description Lo que debería llevar la máquina y cada una de sus partes.
         */
        get: operations["getActivosByIdPiezas"];
        /** Cambiar la lista de piezas de la máquina */
        put: operations["putActivosByIdPiezas"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/reactivar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Volver a poner en uso una máquina de baja
         * @description Sus planes siguen parados.
         */
        post: operations["postActivosByIdReactivar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/seguridad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Riesgos, consignación y EPI de la máquina */
        put: operations["putActivosByIdSeguridad"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/tecnica": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Datos técnicos de la máquina */
        get: operations["getActivosByIdTecnica"];
        /** Cambiar los datos técnicos */
        put: operations["putActivosByIdTecnica"];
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
    "/api/activos/{id}/usos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Últimas horas apuntadas
         * @description Como mucho 20. Las horas son las que valen, ya corregidas; las apuntadas, las que se pusieron.
         */
        get: operations["getActivosByIdUsos"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/activos/{id}/usos/{uso}/corregir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Corregir unas horas apuntadas
         * @description El apunte original se conserva.
         */
        post: operations["postActivosByIdUsosByUsoCorregir"];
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
    "/api/adjuntos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Fotos y documentos de una orden o máquina */
        get: operations["getAdjuntos"];
        put?: never;
        /** Subir una foto o un PDF */
        post: operations["postAdjuntos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/adjuntos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** El archivo */
        get: operations["getAdjuntosById"];
        put?: never;
        post?: never;
        /**
         * Borrar un archivo
         * @description Quien lo subió, o quien gestiona la máquina o planifica la orden. Con la orden cerrada, solo quien planifica.
         */
        delete: operations["deleteAdjuntosById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/adjuntos/{id}/firmas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Revisar un archivo de calidad y firmarlo */
        post: operations["postAdjuntosByIdFirmas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/adjuntos/{id}/liberar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dejar que se abra un archivo retenido
         * @description Quien gestiona la máquina o planifica la orden, con un motivo.
         */
        post: operations["postAdjuntosByIdLiberar"];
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
    "/api/almacen/compra": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** La lista de compra: lo que hay que pedir y no está en camino, con los proveedores a los que se le puede comprar cada cosa, cuántos días dura lo que queda y los equivalentes que tienen existencias */
        get: operations["getAlmacenCompra"];
        put?: never;
        /** Prepara los pedidos de lo marcado, uno por proveedor y en borrador. Si ya hay un borrador con ese proveedor, se añade a él. */
        post: operations["postAlmacenCompra"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/lotes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Corregir un lote, retirarlo o volver a permitirlo */
        put: operations["putAlmacenLotesById"];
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
    "/api/almacen/movimientos/{id}/corregir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dejar sin efecto una entrada sin pedido o un ajuste
         * @description Apunta el movimiento contrario. El original no se toca.
         */
        post: operations["postAlmacenMovimientosByIdCorregir"];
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
    "/api/almacen/pedidos/{id}/devolucion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Devolver al proveedor algo que ya había entrado */
        post: operations["postAlmacenPedidosByIdDevolucion"];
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
    "/api/almacen/recuentos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los recuentos del almacén */
        get: operations["getAlmacenRecuentos"];
        put?: never;
        /** Empezar a contar un almacén */
        post: operations["postAlmacenRecuentos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/recuentos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Un recuento con lo contado
         * @description Lo que dice el programa solo sale en lo que ya se ha contado.
         */
        get: operations["getAlmacenRecuentosById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/recuentos/{id}/cerrar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cerrar el recuento y ajustar las existencias */
        post: operations["postAlmacenRecuentosByIdCerrar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/recuentos/{id}/repuestos/{repuesto}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Apuntar lo contado de un repuesto */
        put: operations["putAlmacenRecuentosByIdRepuestosByRepuesto"];
        post?: never;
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
    "/api/almacen/repuestos/{id}/control": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Decir si hay que saber el lote o el número de serie */
        put: operations["putAlmacenRepuestosByIdControl"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/repuestos/{id}/datos-tecnicos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Datos técnicos de un rodamiento o un husillo de bolas
         * @description Medidas en mm, cargas en kN y velocidades en rpm.
         */
        get: operations["getAlmacenRepuestosByIdDatosTecnicos"];
        /**
         * Poner los datos técnicos de un rodamiento o un husillo de bolas
         * @description Responsables y administradores. Lo que no llega se borra.
         */
        put: operations["putAlmacenRepuestosByIdDatosTecnicos"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/repuestos/{id}/equivalentes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los repuestos que sirven igual, con lo que hay disponible de cada uno */
        get: operations["getAlmacenRepuestosByIdEquivalentes"];
        /** Cambia la lista de equivalentes del repuesto (sustituye a la anterior) */
        put: operations["putAlmacenRepuestosByIdEquivalentes"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/repuestos/{id}/lotes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los lotes de un repuesto, dónde están y en qué órdenes se han usado */
        get: operations["getAlmacenRepuestosByIdLotes"];
        put?: never;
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
    "/api/almacen/repuestos/{id}/proveedores": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** A quién se le puede comprar el repuesto, de qué marca y a qué precio */
        get: operations["getAlmacenRepuestosByIdProveedores"];
        /** Cambia la lista de proveedores del repuesto (sustituye a la anterior); uno es el habitual */
        put: operations["putAlmacenRepuestosByIdProveedores"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/revisiones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que ha llegado y hay que revisar, y lo último revisado */
        get: operations["getAlmacenRevisiones"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/revisiones/{id}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Aceptar todo, una parte o nada de lo que ha llegado
         * @description Lo aceptado entra en el almacén. Lo rechazado no llega a contar.
         */
        post: operations["postAlmacenRevisionesByIdDecision"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/solicitudes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las solicitudes de compra */
        get: operations["getAlmacenSolicitudes"];
        put?: never;
        /** Pedir que se compre algo */
        post: operations["postAlmacenSolicitudes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/solicitudes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una solicitud con sus líneas y sus decisiones */
        get: operations["getAlmacenSolicitudesById"];
        /** Corregir una solicitud sin decidir o rechazada */
        put: operations["putAlmacenSolicitudesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/solicitudes/{id}/cancelar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cancelar una solicitud de la que no se ha pedido nada */
        post: operations["postAlmacenSolicitudesByIdCancelar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/solicitudes/{id}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Aprobar todo, una parte o nada
         * @description Por debajo del importe que ponga la organización decide quien lleva el almacén. Desde ahí, quien aprueba las compras.
         */
        post: operations["postAlmacenSolicitudesByIdDecision"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/solicitudes/{id}/pedir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Pasar lo aprobado a pedidos en borrador */
        post: operations["postAlmacenSolicitudesByIdPedir"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/almacen/traslados": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Pasar un repuesto de un almacén a otro */
        post: operations["postAlmacenTraslados"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/amfes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los AMFE de la organización */
        get: operations["getAmfes"];
        put?: never;
        /** Empezar un AMFE */
        post: operations["postAmfes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/amfes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un AMFE con sus fallos */
        get: operations["getAmfesById"];
        /** Cambiar un AMFE */
        put: operations["putAmfesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/amfes/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Aprobar, retirar o recuperar un AMFE */
        post: operations["postAmfesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/amfes/{id}/filas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar un fallo posible */
        post: operations["postAmfesByIdFilas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/amfes/{id}/filas/{fila}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar lo que dice un fallo */
        put: operations["putAmfesByIdFilasByFila"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/amfes/{id}/filas/{fila}/decidir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Volver a puntuar un fallo, aceptarlo o quitarlo */
        post: operations["postAmfesByIdFilasByFilaDecidir"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/amfes/escala": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Con qué se puntúa */
        get: operations["getAmfesEscala"];
        put?: never;
        /** Cambiar con qué se puntúa */
        post: operations["postAmfesEscala"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/analisis": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Análisis de causa raíz */
        get: operations["getAnalisis"];
        put?: never;
        /** Empezar un análisis */
        post: operations["postAnalisis"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/analisis/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un análisis con sus porqués, su diagrama, sus averías y sus acciones */
        get: operations["getAnalisisById"];
        /**
         * Cambiar o cerrar un análisis
         * @description Para cerrarlo hace falta la causa raíz.
         */
        put: operations["putAnalisisById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/analisis/candidatos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Averías que se repiten y piden un análisis
         * @description El mismo elemento de la misma máquina con 3 averías o más en 180 días y sin análisis abierto.
         */
        get: operations["getAnalisisCandidatos"];
        put?: never;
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
         * @description Técnicos, responsables y administradores activos, con su carga (órdenes asignadas sin terminar y sus horas estimadas). Para quien planifica.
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
    "/api/auditorias-calidad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las auditorías de calidad */
        get: operations["getAuditoriasCalidad"];
        put?: never;
        /** Preparar una auditoría */
        post: operations["postAuditoriasCalidad"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auditorias-calidad/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una auditoría con su equipo, sus puntos y sus cambios */
        get: operations["getAuditoriasCalidadById"];
        /** Cambiar cómo se prepara, si no ha empezado */
        put: operations["putAuditoriasCalidadById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auditorias-calidad/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Empezar, mandar el informe, devolverlo, aprobarlo, cerrarla o cancelarla */
        post: operations["postAuditoriasCalidadByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auditorias-calidad/{id}/puntos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar algo que no estaba en la lista */
        post: operations["postAuditoriasCalidadByIdPuntos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auditorias-calidad/{id}/puntos/{punto}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Contestar un punto */
        put: operations["putAuditoriasCalidadByIdPuntosByPunto"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auditorias-calidad/{id}/puntos/{punto}/derivar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Abrir la no conformidad o la acción que sale de un punto */
        post: operations["postAuditoriasCalidadByIdPuntosByPuntoDerivar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auditorias-calidad/listas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las listas de preguntas */
        get: operations["getAuditoriasCalidadListas"];
        put?: never;
        /** Guardar una lista de preguntas */
        post: operations["postAuditoriasCalidadListas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auditorias-calidad/listas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar o retirar una lista de preguntas */
        put: operations["putAuditoriasCalidadListasById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ausencias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las ausencias de ahora y las que vienen */
        get: operations["getAusencias"];
        put?: never;
        /**
         * Apuntar que alguien no va a estar
         * @description No se pide el motivo.
         */
        post: operations["postAusencias"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ausencias/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar una ausencia, porque ha vuelto antes o era un error */
        delete: operations["deleteAusenciasById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/autoevaluaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las autoevaluaciones de la organización */
        get: operations["getAutoevaluaciones"];
        put?: never;
        /** Empezar una autoevaluación */
        post: operations["postAutoevaluaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/autoevaluaciones/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una autoevaluación, con sus criterios */
        get: operations["getAutoevaluacionesById"];
        /** Cambiar sus datos */
        put: operations["putAutoevaluacionesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/autoevaluaciones/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Juntar las notas, terminarla, volver atrás o quitarla */
        post: operations["postAutoevaluacionesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/autoevaluaciones/{id}/notas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Puntuar un criterio */
        put: operations["putAutoevaluacionesByIdNotas"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/autoevaluaciones/modelos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Con qué se evalúa, la última versión de cada modelo */
        get: operations["getAutoevaluacionesModelos"];
        put?: never;
        /** Guardar un modelo, u otra versión del que ya hay */
        post: operations["postAutoevaluacionesModelos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/autoevaluaciones/reconocimientos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Evaluaciones de fuera, sellos y premios */
        get: operations["getAutoevaluacionesReconocimientos"];
        put?: never;
        /** Apuntar una evaluación de fuera o un premio */
        post: operations["postAutoevaluacionesReconocimientos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/autoevaluaciones/reconocimientos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar una evaluación de fuera o un premio */
        put: operations["putAutoevaluacionesReconocimientosById"];
        post?: never;
        /** Borrar una evaluación de fuera o un premio */
        delete: operations["deleteAutoevaluacionesReconocimientosById"];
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
    "/api/busqueda": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Buscar en todo lo que la persona puede abrir
         * @description Sin distinguir tildes, mayúsculas ni los guiones de los códigos; tienen que estar todas las palabras. Cada persona encuentra solo lo que ya ve en sus listas: su organización, sus máquinas, sus permisos y los módulos activados.
         */
        get: operations["getBusqueda"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/busqueda/recomendaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lo que se recomienda antes de escribir
         * @description Las órdenes abiertas de la persona, las averías urgentes y las máquinas paradas. Los grupos vacíos no salen.
         */
        get: operations["getBusquedaRecomendaciones"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/calendario": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** El horario que vale en la organización */
        get: operations["getCalendario"];
        /**
         * Cambiar el horario
         * @description Guarda una versión nueva. Las averías que ya tienen plazos conservan los suyos.
         */
        put: operations["putCalendario"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/calidad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Todo lo que falta por hacer en calidad y de dónde vienen las no conformidades */
        get: operations["getCalidad"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/coberturas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los contratos y garantías, con cómo está cada uno */
        get: operations["getCoberturas"];
        put?: never;
        /**
         * Crear un contrato o una garantía
         * @description Quien lleva los costes.
         */
        post: operations["postCoberturas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/coberturas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un contrato o garantía con sus máquinas, sus órdenes y sus cambios */
        get: operations["getCoberturasById"];
        /**
         * Cambiar un contrato o una garantía
         * @description Quien lleva los costes. Queda apuntado qué cambió y por qué.
         */
        put: operations["putCoberturasById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/coberturas/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ponerlo en vigor, suspenderlo o darlo por terminado
         * @description Suspender y terminar piden un motivo.
         */
        post: operations["postCoberturasByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Qué sabe hacer cada persona, qué se pide y su formación */
        get: operations["getCompetencias"];
        put?: never;
        /** Añadir algo que hay que saber hacer */
        post: operations["postCompetencias"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar algo que hay que saber hacer */
        put: operations["putCompetenciasById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/evaluaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Poner el nivel de una persona */
        post: operations["postCompetenciasEvaluaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/evaluaciones/{id}/retirar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Retirar el nivel de una persona */
        post: operations["postCompetenciasEvaluacionesRetirarById"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/formaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Añadir una formación */
        post: operations["postCompetenciasFormaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/formaciones/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar una formación o decir cómo acabó */
        put: operations["putCompetenciasFormacionesById"];
        post?: never;
        /** Quitar una formación */
        delete: operations["deleteCompetenciasFormacionesById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/mias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que sé hacer y mi formación */
        get: operations["getCompetenciasMias"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/mias/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Decir cómo me veo yo */
        put: operations["putCompetenciasMiasById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/perfiles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Añadir un perfil de trabajo */
        post: operations["postCompetenciasPerfiles"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/perfiles/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar un perfil de trabajo */
        put: operations["putCompetenciasPerfilesById"];
        post?: never;
        /** Quitar un perfil de trabajo */
        delete: operations["deleteCompetenciasPerfilesById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/personas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Todas las evaluaciones de una persona */
        get: operations["getCompetenciasPersonasById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/requisitos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Pedir un nivel en un perfil, un tipo de máquina o una máquina */
        post: operations["postCompetenciasRequisitos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/competencias/requisitos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Dejar de pedir un nivel */
        delete: operations["deleteCompetenciasRequisitosById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/componentes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las piezas que lleva y ha llevado una máquina */
        get: operations["getComponentes"];
        put?: never;
        /**
         * Apuntar una pieza montada
         * @description Quien cambia las máquinas o ejecuta órdenes.
         */
        post: operations["postComponentes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/componentes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Corregir los datos del montaje */
        put: operations["putComponentesById"];
        post?: never;
        /**
         * Borrar una pieza apuntada por error
         * @description No se borran las que montó o quitó una orden de trabajo.
         */
        delete: operations["deleteComponentesById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/componentes/{id}/desmontar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Quitar una pieza de la máquina */
        post: operations["postComponentesByIdDesmontar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/consola": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Las partes de la administración que puede usar quien pregunta, con sus acciones y un resumen
         * @description Solo salen las partes y las acciones que la persona puede usar. Los resúmenes se cuentan en su ámbito (la organización en la que trabaja y las que administra o audita). La pantalla solo enseña: decide cada ruta.
         */
        get: operations["getConsola"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/continuidad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** El plan de continuidad: servicios críticos, simulaciones registradas y restauraciones por registrar */
        get: operations["getContinuidad"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/continuidad/servicios": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Añadir un servicio crítico al plan */
        post: operations["postContinuidadServicios"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/continuidad/servicios/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cambiar o retirar un servicio crítico */
        post: operations["postContinuidadServiciosById"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/continuidad/simulaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Registrar un simulacro o un ensayo de restauración y compararlo con los objetivos
         * @description Un ensayo de restauración toma lo medido de una restauración informada por el programa de copias. Un simulacro lleva su secuencia de pasos. No se cambian ni se borran.
         */
        post: operations["postContinuidadSimulaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los controles hechos y por hacer */
        get: operations["getControles"];
        put?: never;
        /** Empezar un control */
        post: operations["postControles"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un control con sus medidas */
        get: operations["getControlesById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/{id}/anular": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Anular un control que no tenía que haberse empezado */
        post: operations["postControlesByIdAnular"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/{id}/decidir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Decidir qué se hace con lo que se ha mirado */
        post: operations["postControlesByIdDecidir"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/{id}/medidas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar o corregir medidas */
        post: operations["postControlesByIdMedidas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/{id}/otra-tanda": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sacar más piezas cuando con las primeras no basta */
        post: operations["postControlesByIdOtraTanda"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/{id}/terminar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Dar por medido un control */
        post: operations["postControlesByIdTerminar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/de": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los planes de control que valen para una orden o una entrada y cómo van */
        get: operations["getControlesDe"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/planes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los planes de control */
        get: operations["getControlesPlanes"];
        put?: never;
        /** Preparar un plan de control */
        post: operations["postControlesPlanes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/planes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Preparar un cambio en un plan de control */
        put: operations["putControlesPlanesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/controles/planes/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Aprobar o descartar el cambio, o retirar el plan */
        post: operations["postControlesPlanesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/copias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que ha informado el programa de copias (las 50 últimas) y si hay algo que avisar */
        get: operations["getCopias"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/copias/registro": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Informar de una copia, comprobación o restauración (lo manda el programa de copias)
         * @description Solo con una cuenta técnica que pueda gestionar los ajustes. No se manda la copia ni su clave, solo lo que pasó.
         */
        post: operations["postCopiasRegistro"];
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
    "/api/costes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Costes de un año por mes, máquina y tipo, frente al presupuesto
         * @description Órdenes terminadas o cerradas, en el mes en que se terminaron. Mano de obra: partes de horas (o las horas del cierre) por el coste por hora de cada persona.
         */
        get: operations["getCostes"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/costes/cargos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los gastos de un año que no salen de una orden */
        get: operations["getCostesCargos"];
        put?: never;
        /** Apuntar un gasto sin orden o dinero que vuelve */
        post: operations["postCostesCargos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/costes/cargos/{id}/anular": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Anular un gasto, con el motivo */
        post: operations["postCostesCargosByIdAnular"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/costes/presupuestos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Presupuestos de un año */
        get: operations["getCostesPresupuestos"];
        /** Poner el presupuesto de un año (de la planta o de una máquina) */
        put: operations["putCostesPresupuestos"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/costes/presupuestos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar un presupuesto */
        delete: operations["deleteCostesPresupuestosById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/criticidad/metodo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los criterios de criticidad de la organización */
        get: operations["getCriticidadMetodo"];
        /**
         * Cambiar los criterios de criticidad
         * @description Quien administra la organización. Vale para las evaluaciones nuevas; las hechas no cambian.
         */
        put: operations["putCriticidadMetodo"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/cuentas-tecnicas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las cuentas técnicas de esta organización */
        get: operations["getCuentasTecnicas"];
        put?: never;
        /**
         * Crear una cuenta técnica
         * @description Para una integración: no entra con contraseña. Devuelve su credencial una sola vez. Solo con un rol cuyos permisos tiene quien la crea.
         */
        post: operations["postCuentasTecnicas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/cuentas-tecnicas/{id}/rotar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Rotar la credencial de una cuenta técnica
         * @description La anterior deja de valer al momento. No toca ninguna otra cuenta.
         */
        post: operations["postCuentasTecnicasByIdRotar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/datos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Las tablas que puede ver la persona, por grupos y con cuántas filas ve en cada una
         * @description Salen según sus permisos, los módulos activados y la organización en la que trabaja.
         */
        get: operations["getDatos"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/datos/{tabla}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Las filas de una tabla, por páginas y con la pantalla donde se cambia cada una
         * @description Las contraseñas, las sesiones y las credenciales no se enseñan a nadie. Los importes de las órdenes piden `costes.ver`.
         */
        get: operations["getDatosByTabla"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/delegaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Delegaciones de esta organización
         * @description Las mías (dadas y recibidas); quien gestiona las personas, todas las de la organización.
         */
        get: operations["getDelegaciones"];
        put?: never;
        /**
         * Delegar permisos en otra persona por un tiempo
         * @description Solo lo que se tiene aquí por el rol o por permisos propios, nunca la administración. Como mucho 90 días, con motivo. Vale mientras quien delega lo siga teniendo.
         */
        post: operations["postDelegaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/delegaciones/{id}/revocar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Revocar una delegación
         * @description Quien la dio o quien gestiona las personas.
         */
        post: operations["postDelegacionesByIdRevocar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/delegaciones/delegables": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los permisos que puedo delegar aquí */
        get: operations["getDelegacionesDelegables"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/delegaciones/personas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * En quién se puede delegar aquí
         * @description Las personas activas de esta organización, salvo quien pregunta y las cuentas técnicas.
         */
        get: operations["getDelegacionesPersonas"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/documentos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Los documentos que ve la persona
         * @description Quien no los prepara ni los aprueba solo ve los que valen hoy.
         */
        get: operations["getDocumentos"];
        put?: never;
        /**
         * Dar de alta un documento
         * @description Con su primera revisión en borrador.
         */
        post: operations["postDocumentos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/documentos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un documento y sus revisiones */
        get: operations["getDocumentosById"];
        /** Cambiar la ficha */
        put: operations["putDocumentosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/documentos/{id}/aprobar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Aprobar y publicar
         * @description La revisión anterior deja de valer el día en que empieza esta.
         */
        post: operations["postDocumentosByIdAprobar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/documentos/{id}/borrador": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar la revisión que se prepara */
        put: operations["putDocumentosByIdBorrador"];
        post?: never;
        /** Descartar la revisión que se prepara */
        delete: operations["deleteDocumentosByIdBorrador"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/documentos/{id}/devolver": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Devolver para corregir */
        post: operations["postDocumentosByIdDevolver"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/documentos/{id}/enviar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Enviar a aprobar */
        post: operations["postDocumentosByIdEnviar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/documentos/{id}/retirar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Dejar de usarlo */
        post: operations["postDocumentosByIdRetirar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/documentos/{id}/revisiones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Empezar otra revisión */
        post: operations["postDocumentosByIdRevisiones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/emergencia": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** El acceso de emergencia propio en la organización en la que se trabaja */
        get: operations["getEmergencia"];
        put?: never;
        /**
         * Activar el acceso de emergencia
         * @description Solo las personas designadas. Entre media hora y 4 horas. Pide haber confirmado la identidad hace poco.
         */
        post: operations["postEmergencia"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/emergencia/{id}/revisar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Revisarlo después, por otra persona que administre */
        post: operations["postEmergenciaByIdRevisar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/emergencia/{id}/terminar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Terminarlo antes de tiempo */
        post: operations["postEmergenciaByIdTerminar"];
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
    "/api/entrar/segundo-factor": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Segundo paso al entrar
         * @description Con 5 códigos fallidos en 15 minutos, responde 429.
         */
        post: operations["postEntrarSegundoFactor"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entregas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Qué tiene y qué le falta a cada persona */
        get: operations["getEntregas"];
        put?: never;
        /** Dar a alguien una herramienta, un EPI o un aparato */
        post: operations["postEntregas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entregas/{id}/respuesta": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Decir si se ha recibido bien */
        post: operations["postEntregasByIdRespuesta"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entregas/{id}/sucesos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar que algo vuelve, se rompe, se pierde o cambia de manos */
        post: operations["postEntregasByIdSucesos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entregas/comprobar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Pedir a cada persona que mire si tiene lo suyo */
        post: operations["postEntregasComprobar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entregas/dotaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que tiene que tener quien hace cada trabajo */
        get: operations["getEntregasDotaciones"];
        put?: never;
        /** Añadir una dotación */
        post: operations["postEntregasDotaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entregas/dotaciones/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar una dotación */
        put: operations["putEntregasDotacionesById"];
        post?: never;
        /** Quitar una dotación */
        delete: operations["deleteEntregasDotacionesById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entregas/mias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que tengo yo */
        get: operations["getEntregasMias"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/entregas/personas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que tiene y ha tenido una persona */
        get: operations["getEntregasPersonasById"];
        put?: never;
        post?: never;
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
    "/api/estudios": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los estudios de proceso */
        get: operations["getEstudios"];
        put?: never;
        /** Empezar un estudio */
        post: operations["postEstudios"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/estudios/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un estudio con sus gráficos */
        get: operations["getEstudiosById"];
        /** Cambiar un estudio */
        put: operations["putEstudiosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/estudios/{id}/conclusion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Escribir la conclusión */
        post: operations["postEstudiosByIdConclusion"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/estudios/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Archivar un estudio o recuperarlo */
        post: operations["postEstudiosByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/estudios/{id}/limites": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Dar por buenos los límites que salen de los datos */
        post: operations["postEstudiosByIdLimites"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/estudios/{id}/puntos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Añadir medidas, un punto por fila */
        post: operations["postEstudiosByIdPuntos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/estudios/{id}/puntos/{numero}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Apartar un punto o apuntar qué pasó */
        put: operations["putEstudiosByIdPuntosByNumero"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/estudios/{id}/traer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Traer lo medido en los controles */
        post: operations["postEstudiosByIdTraer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/expedientes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los expedientes que ve la persona */
        get: operations["getExpedientes"];
        put?: never;
        /** Abrir un expediente de soporte o apuntar una intervención técnica */
        post: operations["postExpedientes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/expedientes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un expediente con lo apuntado (las notas internas, solo para quien atiende) */
        get: operations["getExpedientesById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/expedientes/{id}/asignar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Asignar a quien atiende */
        post: operations["postExpedientesByIdAsignar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/expedientes/{id}/entradas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Escribir en un expediente: mensaje, evidencia o nota interna */
        post: operations["postExpedientesByIdEntradas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/expedientes/{id}/escalar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Subir de nivel, con el motivo y, si se sabe, el problema del que es parte */
        post: operations["postExpedientesByIdEscalar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/expedientes/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cambiar el estado: resolver con la solución, cerrar o volver a abrir */
        post: operations["postExpedientesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/expedientes/conocimiento": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Soluciones que sirven a otros, sin decir de quién eran */
        get: operations["getExpedientesConocimiento"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/gamas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Gamas de mantenimiento */
        get: operations["getGamas"];
        put?: never;
        /** Crear una gama */
        post: operations["postGamas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/gamas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una gama con sus tareas y repuestos */
        get: operations["getGamasById"];
        /**
         * Cambiar una gama
         * @description Las tareas y los repuestos se sustituyen. Las órdenes ya creadas guardan los suyos.
         */
        put: operations["putGamasById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/importar/activos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cargar máquinas
         * @description Columnas: codigo, nombre, clase, ubicacion, criticidad, fabricante, modelo, anio, numero_serie, fecha_puesta_servicio, valor_reposicion, ciclo_ideal_s, notas. Con validar es una simulación que solo da el informe previo; sin él, o entran todas o ninguna, y se concilia.
         */
        post: operations["postImportarActivos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/importar/historial": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las cargas consolidadas de la organización, las últimas primero (100 como mucho) */
        get: operations["getImportarHistorial"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/importar/repuestos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cargar repuestos
         * @description Columnas: codigo, descripcion, familia, unidad, fabricante, referencia_fabricante, proveedor, referencia_proveedor, precio, stock_minimo, stock_maximo, punto_pedido, critico, notas. Con validar es una simulación que solo da el informe previo; sin él, o entran todas o ninguna, y se concilia.
         */
        post: operations["postImportarRepuestos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/indicadores/{codigo}/detalle": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** De qué órdenes sale un indicador */
        get: operations["getIndicadoresByCodigoDetalle"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/indicadores/catalogo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Todos los indicadores con de dónde sale cada uno */
        get: operations["getIndicadoresCatalogo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/indicadores/cierres": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un mes cerrado y lo que sale hoy */
        get: operations["getIndicadoresCierres"];
        put?: never;
        /** Volver a calcular un mes cerrado */
        post: operations["postIndicadoresCierres"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/indicadores/disponibilidad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Disponibilidad de cada máquina en el periodo, con el mismo cálculo que el resumen */
        get: operations["getIndicadoresDisponibilidad"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/indicadores/objetivos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los objetivos que valen un día */
        get: operations["getIndicadoresObjetivos"];
        /** Poner, cambiar o quitar un objetivo */
        put: operations["putIndicadoresObjetivos"];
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
    "/api/instrumentos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Aparatos de medida y si se puede medir con ellos */
        get: operations["getInstrumentos"];
        put?: never;
        /** Dar de alta un aparato */
        post: operations["postInstrumentos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un aparato con sus calibraciones y las medidas en duda */
        get: operations["getInstrumentosById"];
        /** Cambiar un aparato */
        put: operations["putInstrumentosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}/actuaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar una calibración, una comprobación o un ajuste */
        post: operations["postInstrumentosByIdActuaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}/actuaciones/{actuacion}/anular": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Anular una actuación mal apuntada */
        post: operations["postInstrumentosByIdActuacionesByActuacionAnular"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Dejarlo fuera de servicio, retirarlo o volver a usarlo */
        post: operations["postInstrumentosByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}/estudios": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Estudios para saber si uno se puede fiar de un aparato */
        get: operations["getInstrumentosByIdEstudios"];
        put?: never;
        /** Preparar un estudio de medición */
        post: operations["postInstrumentosByIdEstudios"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}/estudios/{estudio}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un estudio de medición, con lo que sale */
        get: operations["getInstrumentosByIdEstudiosByEstudio"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}/estudios/{estudio}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cerrar o anular un estudio de medición */
        post: operations["postInstrumentosByIdEstudiosByEstudioEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}/estudios/{estudio}/medidas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Guardar las medidas de un estudio */
        put: operations["putInstrumentosByIdEstudiosByEstudioMedidas"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/instrumentos/{id}/impactos/{impacto}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Decir si vale una medida en duda */
        put: operations["putInstrumentosByIdImpactosByImpacto"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/integraciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Las integraciones de la organización en la que se trabaja
         * @description Con lo que han recibido en los últimos 7 días y los errores.
         */
        get: operations["getIntegraciones"];
        put?: never;
        /**
         * Activar un conector con una cuenta técnica de la organización
         * @description La cuenta técnica tiene que ser activa, de esta organización, no servir ya a otra integración y tener los permisos del conector. Si tiene más, se devuelven en `permisos_de_mas`.
         */
        post: operations["postIntegraciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/integraciones/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Pausar, reanudar o revocar una integración
         * @description Pausar y revocar piden un motivo. Revocada, su credencial deja de valer y su cuenta técnica se suspende. Solo afecta a esta integración.
         */
        post: operations["postIntegracionesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/integraciones/{id}/eventos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los eventos recibidos por una integración, los últimos primero (200 como mucho) */
        get: operations["getIntegracionesByIdEventos"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/integraciones/catalogo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los conectores que se pueden activar, con su canal, versión, configuración, eventos y permisos */
        get: operations["getIntegracionesCatalogo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/integraciones/eventos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Recibir un evento de una integración (lo manda su cuenta técnica)
         * @description La clave identifica el evento: si ya se hizo, se devuelve lo que pasó (`repetido`) sin repetirlo; si quedó en error, se vuelve a intentar. Si no se ha podido hacer, responde 422 con el error y el número de intentos, y se puede volver a enviar con la misma clave. La misma clave con otros datos es un 409, y pausada también.
         */
        post: operations["postIntegracionesEventos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/inventarios": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los inventarios de máquinas */
        get: operations["getInventarios"];
        put?: never;
        /**
         * Empezar un inventario
         * @description Guarda qué máquinas debería haber y dónde.
         */
        post: operations["postInventarios"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/inventarios/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un inventario y sus máquinas */
        get: operations["getInventariosById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/inventarios/{id}/cerrar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cerrar el inventario */
        post: operations["postInventariosByIdCerrar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/inventarios/{id}/comprobar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar una máquina */
        post: operations["postInventariosByIdComprobar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/inventarios/{id}/lineas/{linea}/resolver": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Decidir qué se hace con lo que no cuadra
         * @description Solo el traslado cambia la máquina.
         */
        post: operations["postInventariosByIdLineasByLineaResolver"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/inventarios/{id}/reabrir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Volver a abrirlo */
        post: operations["postInventariosByIdReabrir"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/invitaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Las invitaciones de esta organización
         * @description Quien gestiona las personas.
         */
        get: operations["getInvitaciones"];
        put?: never;
        /**
         * Invitar a una persona a esta organización
         * @description Devuelve el código una sola vez: no se guarda. Si el email ya tiene cuenta, al aceptarla se añade la relación con esta organización.
         */
        post: operations["postInvitaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/invitaciones/{id}/revocar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Anular una invitación que aún no se ha usado */
        post: operations["postInvitacionesByIdRevocar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/invitaciones/aceptar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Aceptar una invitación
         * @description Sin sesión. Sin cuenta: se crea con el nombre y la contraseña. Con cuenta: hace falta su contraseña y se añade la relación. Abre la sesión.
         */
        post: operations["postInvitacionesAceptar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/invitaciones/consultar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ver una invitación antes de aceptarla
         * @description Sin sesión. Dice a qué organización invita y si el email ya tiene cuenta.
         */
        post: operations["postInvitacionesConsultar"];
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
         * @description La organización central añade al catálogo común (pendiente de validar si la instalación lo pide); quien administra otra organización lo propone, o añade un código propio de ella con `local`.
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
    "/api/maestros/{lista}/{codigo}/consolidar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Consolidar un código con otro que es el mismo (queda obsoleto; lo que ya lo usaba no cambia) */
        post: operations["postMaestrosByListaByCodigoConsolidar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/{codigo}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cambiar el estado de un código (validar, rechazar, suspender, dejar obsoleto, archivar…)
         * @description Validar uno pendiente lo hace otra persona que no lo propuso. Dejarlo sin uso pide motivo.
         */
        post: operations["postMaestrosByListaByCodigoEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/{codigo}/externos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los códigos de otros sistemas que corresponden a este */
        get: operations["getMaestrosByListaByCodigoExternos"];
        put?: never;
        /** Apuntar el código de otro sistema (uno por sistema; en cada sistema, de un solo código propio) */
        post: operations["postMaestrosByListaByCodigoExternos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/{codigo}/externos/{sistema}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar el código de un sistema */
        delete: operations["deleteMaestrosByListaByCodigoExternosBySistema"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/{codigo}/renombre": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Proponer un nombre nuevo para un código (lo acepta otra persona que pueda cambiarlo)
         * @description Lo propone quien puede cambiar el código o, para el catálogo común, quien administra una organización. Solo una propuesta pendiente por código.
         */
        post: operations["postMaestrosByListaByCodigoRenombre"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/{codigo}/traducciones/{idioma}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Poner (o quitar, vacío) el nombre del código en otro idioma; el código no cambia */
        put: operations["putMaestrosByListaByCodigoTraduccionesByIdioma"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/correspondencia": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** El código propio que corresponde a uno de otro sistema */
        get: operations["getMaestrosByListaCorrespondencia"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/duplicados": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Parejas de códigos que pueden ser el mismo, para revisarlas (nunca se juntan solas) */
        get: operations["getMaestrosByListaDuplicados"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/importar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cargar códigos desde una hoja de cálculo, con errores y posibles duplicados antes de crear nada
         * @description Con algún error no se crea nada; con `validar`, solo se comprueba. Los posibles duplicados se avisan, pero no paran la carga.
         */
        post: operations["postMaestrosByListaImportar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/renombres": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los cambios de nombre propuestos que faltan por resolver, de los códigos que se ven */
        get: operations["getMaestrosByListaRenombres"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/{lista}/renombres/{id}/resolver": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Aceptar, rechazar (con motivo) o retirar un cambio de nombre propuesto
         * @description Acepta o rechaza otra persona que pueda cambiar el código; la retira quien la propuso. Si el nombre ha cambiado desde que se propuso, no se acepta.
         */
        post: operations["postMaestrosByListaRenombresByIdResolver"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/unidades/{codigo}/conversion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar la magnitud de una unidad y cómo se pasa a la unidad base */
        put: operations["putMaestrosUnidadesByCodigoConversion"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/maestros/unidades/conversion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pasar un valor de una unidad a otra de la misma magnitud
         * @description Entre magnitudes distintas, o entre unidades que solo cuentan, responde 409.
         */
        get: operations["getMaestrosUnidadesConversion"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/masivas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Simular o hacer una operación en bloque, con el resultado de cada ficha
         * @description Con `simular` (por defecto) no se cambia nada. Cada ficha se cambia con la misma ruta que se usa para cambiarla sola, con las mismas reglas. Lo que no es del ámbito de quien la pide no se toca. Como mucho 200 fichas.
         */
        post: operations["postMasivas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/modelos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los modelos de máquina */
        get: operations["getModelos"];
        put?: never;
        /**
         * Añadir un modelo
         * @description Responsables y administradores. Las máquinas que ya lo tenían escrito a mano quedan unidas a él.
         */
        post: operations["postModelos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/modelos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un modelo con sus repuestos y sus planes */
        get: operations["getModelosById"];
        /**
         * Cambiar un modelo
         * @description El fabricante y el nombre cambian también en sus máquinas; sus repuestos y planes, no.
         */
        put: operations["putModelosById"];
        post?: never;
        /** Borrar un modelo sin máquinas */
        delete: operations["deleteModelosById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/modelos/{id}/maquinas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Cómo está cada plantilla de plan en las máquinas de un modelo
         * @description Solo las máquinas que ve la persona, sin las que están de baja.
         */
        get: operations["getModelosByIdMaquinas"];
        put?: never;
        /**
         * Pasar las plantillas elegidas a las máquinas
         * @description Crea los planes que faltan y deja los demás como la plantilla. No toca cuándo se hicieron.
         */
        post: operations["postModelosByIdMaquinas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/no-conformidades": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** No conformidades */
        get: operations["getNoConformidades"];
        put?: never;
        /** Apuntar una no conformidad */
        post: operations["postNoConformidades"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/no-conformidades/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una no conformidad con sus acciones y sus cambios */
        get: operations["getNoConformidadesById"];
        /** Cambiar una no conformidad */
        put: operations["putNoConformidadesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/no-conformidades/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cerrarla, volver a abrirla o decir que está repetida */
        post: operations["postNoConformidadesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/notificaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Mis avisos (los 50 últimos) */
        get: operations["getNotificaciones"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/notificaciones/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Borrar un aviso propio */
        delete: operations["deleteNotificacionesById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/notificaciones/{id}/no-leida": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Dejar un aviso propio como no leído */
        post: operations["postNotificacionesByIdNoLeida"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/notificaciones/leidas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Marcar avisos como leídos
         * @description Sin ids, todos.
         */
        post: operations["postNotificacionesLeidas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/observabilidad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Métricas de la instalación, umbrales, últimas 24 horas y alertas enviadas */
        get: operations["getObservabilidad"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/observabilidad/prueba": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Mandar una alerta de prueba al responsable de una métrica */
        post: operations["postObservabilidadPrueba"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/observabilidad/umbrales/{metrica}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cambiar los umbrales, el responsable o apagar las alertas de una métrica */
        post: operations["postObservabilidadUmbralesByMetrica"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/oee": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * OEE de la planta, de cada máquina y de cada día
         * @description Disponibilidad × rendimiento × calidad, de 0 a 1. Sin tiempo de ciclo ideal no hay rendimiento ni OEE.
         */
        get: operations["getOee"];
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
         * @description Quien solo puede avisar crea un aviso. Quien planifica la crea ya aprobada y puede asignarla. Si la apunta en nombre de otra persona, dice cómo avisó (canal) y quién (avisado_por, o quien si no tiene cuenta).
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
         * @description «asignar» necesita asignado_id y «aprobar» lo admite. «rechazar» necesita motivo_rechazo y comentario y, si se pasa a otra área, area y persona_id. «iniciar» necesita seguridad: true si la máquina tiene riesgos o consignación, y el permiso de trabajo autorizado si lo pide. «terminar» necesita el cierre (en las correctivas, con los códigos de la taxonomía), todas las tareas marcadas y, en las inspecciones obligatorias, el resultado.
         */
        post: operations["postOrdenesByIdAcciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/aprobar-gasto": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Aprobar el gasto presupuestado por el proveedor
         * @description Permiso económico (compras.aprobar), distinto del de planificar. Quien puso el presupuesto no lo aprueba, y desde el umbral de doble aprobación hacen falta dos personas distintas.
         */
        post: operations["postOrdenesByIdAprobarGasto"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/ayudantes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Quién ayuda en la orden además de la persona asignada */
        put: operations["putOrdenesByIdAyudantes"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/cobertura": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Decir con qué contrato o garantía se hace la orden
         * @description Si solo cubre una parte, o si no se usa, hay que decir por qué.
         */
        put: operations["putOrdenesByIdCobertura"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/comprobacion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Decir si lo arreglado funciona */
        post: operations["postOrdenesByIdComprobacion"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/continuacion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dejar trabajo para otra orden
         * @description Las tareas sin marcar pasan a la orden nueva.
         */
        post: operations["postOrdenesByIdContinuacion"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/conversacion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lo hablado sobre la orden
         * @description Quien solo avisó no ve las notas internas ni los avisos de otras personas.
         */
        get: operations["getOrdenesByIdConversacion"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/deshacer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Deshacer el último cambio de estado de una orden
         * @description Solo quien lo ha hecho y durante los dos minutos siguientes. No se deshacen «terminar» ni «cerrar». Queda apuntado en el historial de la orden.
         */
        post: operations["postOrdenesByIdDeshacer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/externalizacion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Orden interna, externa o mixta: proveedor, motivo y presupuesto
         * @description Quien planifica. El proveedor tiene que estar homologado. Cambiar el presupuesto anula su aprobación.
         */
        put: operations["putOrdenesByIdExternalizacion"];
        post?: never;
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
    "/api/ordenes/{id}/mensajes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Escribir un mensaje, una pregunta o una nota interna */
        post: operations["postOrdenesByIdMensajes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/ofertas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Pedir oferta a uno o varios proveedores */
        post: operations["postOrdenesByIdOfertas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/ofertas/{oferta}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Apuntar lo que ha ofrecido un proveedor */
        put: operations["putOrdenesByIdOfertasByOferta"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/ofertas/{oferta}/elegir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Elegir una oferta */
        post: operations["postOrdenesByIdOfertasByOfertaElegir"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/partes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Apuntar horas de trabajo en la orden
         * @description Quien trabaja en ella apunta las suyas; quien planifica, las de cualquiera.
         */
        post: operations["postOrdenesByIdPartes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/partes/{parte}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Borrar un parte de horas */
        delete: operations["deleteOrdenesByIdPartesByParte"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/permiso": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Autorizar el permiso de trabajo */
        post: operations["postOrdenesByIdPermiso"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/planificacion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Programar, estimar, priorizar o asignar una orden
         * @description Quien planifica. Solo cambia lo que llega. Cambiar el permiso de trabajo quita su autorización.
         */
        put: operations["putOrdenesByIdPlanificacion"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/prioridad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** De qué sale la prioridad de una orden y qué plazos lleva */
        get: operations["getOrdenesByIdPrioridad"];
        /**
         * Evaluar una avería y decidir su prioridad
         * @description Pide el motivo si la prioridad se aparta de la que sale de la tabla, o si se baja o se quita un peligro declarado.
         */
        put: operations["putOrdenesByIdPrioridad"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/que-se-nota": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que se nota y quién avisó */
        get: operations["getOrdenesByIdQueSeNota"];
        /** Apuntar lo que ha comprobado mantenimiento */
        put: operations["putOrdenesByIdQueSeNota"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/rechazar-gasto": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Rechazar el gasto presupuestado por el proveedor
         * @description Permiso económico (compras.aprobar). Pide un motivo, borra las aprobaciones que hubiera y deja la orden sin poder empezar hasta que quien planifica cambie el presupuesto, el proveedor o la haga interna. Queda en el historial y en la auditoría.
         */
        post: operations["postOrdenesByIdRechazarGasto"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/recibir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Encargarse de un aviso que te han pasado */
        post: operations["postOrdenesByIdRecibir"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/reclamaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reclamar a quien responde por contrato o garantía */
        post: operations["postOrdenesByIdReclamaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/reclamaciones/{reclamacion}/paso": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar la respuesta a una reclamación o cómo ha acabado */
        post: operations["postOrdenesByIdReclamacionesByReclamacionPaso"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/recuperar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Volver a mirar un aviso rechazado */
        post: operations["postOrdenesByIdRecuperar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/reservas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Reservar un repuesto para la orden
         * @description Lo reservado deja de estar disponible. Otra cantidad cambia la reserva.
         */
        post: operations["postOrdenesByIdReservas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/reservas/{repuesto}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar una reserva */
        delete: operations["deleteOrdenesByIdReservasByRepuesto"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/respuesta": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Por qué no siguió un aviso y si lo arreglado funciona */
        get: operations["getOrdenesByIdRespuesta"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/seguimiento": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Esperas, documentos usados y órdenes que la continúan */
        get: operations["getOrdenesByIdSeguimiento"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/servicios": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Ofertas, tiempos y reclamaciones de los proveedores de una orden */
        get: operations["getOrdenesByIdServicios"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/tareas/{tarea}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Marcar una tarea del checklist
         * @description En las de medida, con el valor el resultado sale solo (bien si está dentro de los límites).
         */
        put: operations["putOrdenesByIdTareasByTarea"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/tiempos-proveedor": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Apuntar cuándo se avisó al proveedor, cuándo llegó y cuándo lo resolvió */
        put: operations["putOrdenesByIdTiemposProveedor"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/{id}/unir": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Unir un aviso repetido a la avería que ya estaba */
        post: operations["postOrdenesByIdUnir"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/en-maquina/{activo}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Averías abiertas de una máquina
         * @description Para que quien avisa vea si ya hay un aviso de lo mismo y no lo duplique.
         */
        get: operations["getOrdenesEnMaquinaByActivo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/ordenes/sintomas/{activo}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que se puede notar en una máquina */
        get: operations["getOrdenesSintomasByActivo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizacion-activa": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar la organización en la que se trabaja */
        put: operations["putOrganizacionActiva"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las organizaciones que administra quien llama */
        get: operations["getOrganizaciones"];
        put?: never;
        /**
         * Crear una organización dentro de una que se administra
         * @description Empieza en el estado «alta».
         */
        post: operations["postOrganizaciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar nombre, nivel, organización de arriba, responsable o notas
         * @description Con `version` (la leída), si otra persona la ha cambiado entretanto responde 409 en lugar de pisar su cambio.
         */
        put: operations["putOrganizacionesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/administradores": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Quién administra la organización y con qué permisos */
        get: operations["getOrganizacionesByIdAdministradores"];
        /**
         * Los administradores con alcance en la organización y en las que cuelgan de ella
         * @description Sustituye a los que había. Solo se dan permisos que tiene quien los da.
         */
        put: operations["putOrganizacionesByIdAdministradores"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/auditoria": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Auditoría de la organización, con filtros y por páginas
         * @description Para quien la administra o tiene `auditoria.ver` en ella. De lo más nuevo a lo más viejo; `antes_de` es el id del último apunte de la página anterior. `accion` acabada en punto filtra por su comienzo («sesion.»).
         */
        get: operations["getOrganizacionesByIdAuditoria"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/auditoria/historial": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Historial de cambios de una cosa, con antes y después, y comparación de dos versiones
         * @description Para quien administra la organización o tiene `auditoria.ver` en ella. Con `a` y `b` (ids de dos versiones del historial), cómo estaba cada campo justo después de cada una. Los campos restringidos salen sin valores.
         */
        get: operations["getOrganizacionesByIdAuditoriaHistorial"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/bloqueos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Poner un bloqueo por investigación
         * @description Mientras no se levante, la organización (y las que cuelgan de ella) no se puede eliminar.
         */
        post: operations["postOrganizacionesByIdBloqueos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/bloqueos/{bid}/levantar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Levantar un bloqueo, con motivo */
        post: operations["postOrganizacionesByIdBloqueosByBidLevantar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/cierre": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Cómo va el cierre de la organización
         * @description Los pasos del cierre (revocar accesos, parar integraciones, exportar, archivar y el plazo de conservación), lo que se conserva siempre y lo que falta para eliminarla. Sin cierre empezado, la lista de pasos va vacía.
         */
        get: operations["getOrganizacionesByIdCierre"];
        put?: never;
        /**
         * Empezar el cierre de la organización
         * @description La pasa a «en baja» si no lo estaba y fija hasta cuándo se conservan sus datos (365 días si no se dice). No se empieza si alguna organización de debajo sigue en uso, ni en la organización a la que pertenece quien lo pide.
         */
        post: operations["postOrganizacionesByIdCierre"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/cierre/autorizar-exportacion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Autorizar la exportación de sus datos
         * @description La autoriza quien administra la organización de arriba (arriba del todo, quien gestiona los derechos de uso), con un motivo. Queda en la auditoría.
         */
        post: operations["postOrganizacionesByIdCierreAutorizarExportacion"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/cierre/exportacion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Descargar la exportación de sus datos
         * @description Solo con la exportación autorizada. Tabla a tabla, sin las columnas internas. Queda en la auditoría.
         */
        get: operations["getOrganizacionesByIdCierreExportacion"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/cierre/parar-integraciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Parar las integraciones de la organización que se cierra
         * @description Suspende sus cuentas técnicas, revoca sus llaves y cierra sus sesiones.
         */
        post: operations["postOrganizacionesByIdCierrePararIntegraciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/cierre/revocar-accesos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Revocar los accesos de la organización que se cierra
         * @description Da de baja sus relaciones, suspende las cuentas de su gente y cierra sus sesiones, y revoca invitaciones pendientes, delegaciones vigentes y accesos del soporte. Solo de esta organización.
         */
        post: operations["postOrganizacionesByIdCierreRevocarAccesos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Módulos y ajustes: el valor, si es propio o heredado y de quién */
        get: operations["getOrganizacionesByIdConfiguracion"];
        /**
         * Cambiar módulos y ajustes
         * @description Un valor null quita el propio y vuelve a heredar. Con `obligatorios`, lo puesto aquí se impone (o deja de imponerse) a las organizaciones de debajo. Lo que impone una de arriba no se cambia (409), ni se deja un módulo sin otro que necesita (409). Apagar un módulo no borra datos.
         */
        put: operations["putOrganizacionesByIdConfiguracion"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/cambios": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Cambios de la configuración que esperan aprobación o su fecha, y los ya resueltos */
        get: operations["getOrganizacionesByIdConfiguracionCambios"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/cambios/{cambio}/aprobar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Aprobar un cambio de riesgo (lo aprueba otra persona distinta de quien lo pidió) */
        post: operations["postOrganizacionesByIdConfiguracionCambiosByCambioAprobar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/cambios/{cambio}/rechazar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Rechazar un cambio guardado (otra persona) o anularlo (quien lo pidió) */
        post: operations["postOrganizacionesByIdConfiguracionCambiosByCambioRechazar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/plantillas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Plantillas de configuración que se pueden usar en la organización (las suyas y las de arriba) */
        get: operations["getOrganizacionesByIdConfiguracionPlantillas"];
        put?: never;
        /** Guardar lo puesto en la organización como plantilla */
        post: operations["postOrganizacionesByIdConfiguracionPlantillas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/aplicar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Aplicar una plantilla en la organización (crea una versión nueva) */
        post: operations["postOrganizacionesByIdConfiguracionPlantillasByPlantillaAplicar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/archivar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Archivar una plantilla (deja de ofrecerse; no se borra) */
        post: operations["postOrganizacionesByIdConfiguracionPlantillasByPlantillaArchivar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/diferencias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que cambiaría al aplicar la plantilla, y lo que se deja fuera porque lo impone una de arriba */
        get: operations["getOrganizacionesByIdConfiguracionPlantillasByPlantillaDiferencias"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/versiones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Versiones de la configuración, de la más reciente a la más antigua */
        get: operations["getOrganizacionesByIdConfiguracionVersiones"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/versiones/{numero}/restaurar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Volver a poner la configuración de una versión (crea una versión nueva) */
        post: operations["postOrganizacionesByIdConfiguracionVersionesByNumeroRestaurar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/configuracion/versiones/comparar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que cambia entre dos versiones, o entre una y cómo está ahora */
        get: operations["getOrganizacionesByIdConfiguracionVersionesComparar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/consumo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** El consumo de la organización por métrica, medido cada mes y con sus correcciones */
        get: operations["getOrganizacionesByIdConsumo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/consumo/ajustes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Corregir el consumo de un mes, con motivo (se añade la corrección; lo medido no se cambia) */
        post: operations["postOrganizacionesByIdConsumoAjustes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/cuotas/{metrica}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Poner, cambiar o quitar (aviso y límite vacíos) una cuota */
        put: operations["putOrganizacionesByIdCuotasByMetrica"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/derechos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** El derecho de uso de la organización, sus versiones y sus cuotas con el consumo */
        get: operations["getOrganizacionesByIdDerechos"];
        put?: never;
        /** Poner un derecho de uso nuevo (una versión más, con fecha de efecto) */
        post: operations["postOrganizacionesByIdDerechos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/derechos/simular": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ver qué pasaría con un derecho de uso nuevo, sin guardarlo */
        post: operations["postOrganizacionesByIdDerechosSimular"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/emergencia": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Personas de la organización, cuáles están designadas y accesos que ha habido */
        get: operations["getOrganizacionesByIdEmergencia"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/emergencia/personas/{persona}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Designar a una persona o dejar de hacerlo */
        put: operations["putOrganizacionesByIdEmergenciaPersonasByPersona"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/entornos-prueba": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Crear un entorno de prueba con una copia de sus datos
         * @description Los datos van de la organización real a la de prueba, nunca al revés. No se copian personas ni órdenes.
         */
        post: operations["postOrganizacionesByIdEntornosPrueba"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cambiar el estado de la organización
         * @description Al eliminarla se borran los datos personales de su gente. Suspender, dar de baja, archivar, eliminar o reactivar piden un motivo; pasar a prueba o a activa pide lo obligatorio de la puesta en marcha (persona responsable, la de arriba en uso y un derecho de uso que deje trabajar). Queda en la auditoría.
         */
        post: operations["postOrganizacionesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/permisos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Simular los permisos de una persona en la organización y explicar de dónde sale cada uno
         * @description Usa el mismo cálculo que el servidor en cada petición. Con `permiso`, `decision` dice si podría hacer esa acción. Solo para personas de las organizaciones que se administran.
         */
        get: operations["getOrganizacionesByIdPermisos"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/puesta-en-marcha": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Puesta en marcha de la organización
         * @description Los pasos para dejarla lista, cuáles son obligatorios y cuáles están hechos, y su estado de preparación. Mientras falte un paso obligatorio no puede pasar de «en alta» a prueba ni a activa.
         */
        get: operations["getOrganizacionesByIdPuestaEnMarcha"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/retencion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las categorías de datos, su retención y los bloqueos de la organización */
        get: operations["getOrganizacionesByIdRetencion"];
        put?: never;
        /**
         * Poner, cambiar o quitar la retención de una categoría
         * @description Días que se conservan como mínimo los datos de esa categoría después de cerrar la organización, y la obligación o decisión que lo pide. Sin días, se quita. Pide motivo y queda en la auditoría.
         */
        post: operations["postOrganizacionesByIdRetencion"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/transferencias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las transferencias de la organización a sus entornos de prueba, las últimas primero */
        get: operations["getOrganizacionesByIdTransferencias"];
        put?: never;
        /**
         * Simular una transferencia a un entorno de prueba de la organización
         * @description Calcula el manifiesto (cuánto de cada cosa nueva se copiaría) y deja la transferencia propuesta, a la espera de que la apruebe otra persona. No copia nada. Solo hacia un entorno de prueba de esta organización.
         */
        post: operations["postOrganizacionesByIdTransferencias"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/transferencias/{tid}/aprobar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Aprobar y hacer una transferencia propuesta, y conciliarla
         * @description La aprueba otra persona que administre la organización, no quien la propuso. Si lo que se copiaría ha cambiado desde la simulación, responde 409 y hay que volver a simular.
         */
        post: operations["postOrganizacionesByIdTransferenciasByTidAprobar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/transferencias/{tid}/deshacer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Deshacer una transferencia hecha, si nadie ha trabajado con lo copiado */
        post: operations["postOrganizacionesByIdTransferenciasByTidDeshacer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organizaciones/{id}/transferencias/{tid}/rechazar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Rechazar una transferencia propuesta */
        post: operations["postOrganizacionesByIdTransferenciasByTidRechazar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/panel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que pide atención hoy en la organización */
        get: operations["getPanel"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/paradas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las paradas programadas */
        get: operations["getParadas"];
        put?: never;
        /** Proponer una parada */
        post: operations["postParadas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/paradas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una parada con sus trabajos y cuándo toca cada uno */
        get: operations["getParadasById"];
        /** Cambiar una parada */
        put: operations["putParadasById"];
        post?: never;
        /** Borrar una parada que no se llegó a acordar */
        delete: operations["deleteParadasById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/paradas/{id}/bases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Guardar las fechas nuevas de una parada acordada */
        post: operations["postParadasByIdBases"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/paradas/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Acordar, terminar o cancelar una parada */
        post: operations["postParadasByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/paradas/{id}/programar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Poner en cada orden el día que le toca */
        post: operations["postParadasByIdProgramar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/paradas/{id}/trabajos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Añadir un trabajo a una parada */
        post: operations["postParadasByIdTrabajos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/paradas/{id}/trabajos/{trabajo}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar un trabajo de una parada */
        put: operations["putParadasByIdTrabajosByTrabajo"];
        post?: never;
        /** Quitar un trabajo de una parada */
        delete: operations["deleteParadasByIdTrabajosByTrabajo"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/paradas/{id}/trabajos/{trabajo}/hecho": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Dar por hecho un trabajo sin orden */
        post: operations["postParadasByIdTrabajosByTrabajoHecho"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/personas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * La ficha breve de una persona, la que sale al pulsar su nombre
         * @description Para cualquiera de la organización. Solo personas con relación con ella o con una de las de arriba. El teléfono es para quien planifica o gestiona personas, y la última conexión, para quien las gestiona.
         */
        get: operations["getPersonasById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/plan": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Plan de un periodo (por defecto, 7 días desde hoy)
         * @description Órdenes abiertas sin programar, atrasadas o programadas en el periodo.
         */
        get: operations["getPlan"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/plan/ventanas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Añadir una ventana de parada de producción
         * @description Sin máquina: toda la planta.
         */
        post: operations["postPlanVentanas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/plan/ventanas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar una ventana de parada */
        delete: operations["deletePlanVentanasById"];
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
        /** Un plan con sus órdenes y sus cambios */
        get: operations["getPlanesById"];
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
    "/api/planes/{id}/aplazar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dejar un plan para más adelante
         * @description No se puede con una inspección obligatoria ni con una orden del plan abierta.
         */
        post: operations["postPlanesByIdAplazar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/planes/{id}/orden": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Generar ya la orden de un plan
         * @description Aunque no le toque todavía. El plan tiene que estar en uso y sin otra orden abierta.
         */
        post: operations["postPlanesByIdOrden"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/planes/{id}/plantilla": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Guardar un plan como plantilla del modelo de su máquina */
        post: operations["postPlanesByIdPlantilla"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/planes/{id}/saltar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Saltar la próxima vez de un plan
         * @description Se da por hecha sin hacerla, y el plan vuelve a tocar un periodo después. Queda en la auditoría. No se puede con una orden del plan abierta.
         */
        post: operations["postPlanesByIdSaltar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/planes/{id}/version": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Aprobar, rechazar o retirar el cambio que espera un plan
         * @description Si la organización pide aprobación, no lo decide quien lo pidió.
         */
        post: operations["postPlanesByIdVersion"];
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
    "/api/planes/prevision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lo que va a tocar en los próximos meses, en horas de trabajo y en repuestos
         * @description Supone que cada vez se hace el día que toca. No crea órdenes.
         */
        get: operations["getPlanesPrevision"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/plantillas-tecnicas/{clase}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Datos técnicos que se piden a una clase */
        get: operations["getPlantillasTecnicasByClase"];
        /**
         * Cambiar los datos que se piden
         * @description Los valores ya puestos no se borran ni se convierten.
         */
        put: operations["putPlantillasTecnicasByClase"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/plantillas-tecnicas/{clase}/impacto": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ver qué pasaría al cambiarlos */
        post: operations["postPlantillasTecnicasByClaseImpacto"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/plazos-atencion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** La tabla de prioridades y los plazos que valen en la organización */
        get: operations["getPlazosAtencion"];
        /**
         * Cambiar la tabla de prioridades y los plazos
         * @description Guarda una versión nueva. Las averías que ya tienen plazos conservan los suyos.
         */
        put: operations["putPlazosAtencion"];
        post?: never;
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
    "/api/produccion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Producción apuntada (por defecto, los últimos 30 días) */
        get: operations["getProduccion"];
        put?: never;
        /**
         * Apuntar la producción de un turno
         * @description Si ya estaba (misma máquina, día y turno), se corrige.
         */
        post: operations["postProduccion"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/produccion/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Borrar un registro de producción */
        delete: operations["deleteProduccionById"];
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
    "/api/proyectos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Proyectos de mejora */
        get: operations["getProyectos"];
        put?: never;
        /** Empezar un proyecto de mejora */
        post: operations["postProyectos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proyectos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un proyecto de mejora */
        get: operations["getProyectosById"];
        /** Cambiar un proyecto de mejora */
        put: operations["putProyectosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proyectos/{id}/entregas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar que está hecho algo de lo que se pide */
        post: operations["postProyectosByIdEntregas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proyectos/{id}/entregas/{entrega}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar algo dado por hecho */
        delete: operations["deleteProyectosByIdEntregasByEntrega"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proyectos/{id}/medidas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apuntar una medida */
        post: operations["postProyectosByIdMedidas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proyectos/{id}/medidas/{medida}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar una medida */
        delete: operations["deleteProyectosByIdMedidasByMedida"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proyectos/{id}/paso": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Pasar de fase, volver, dar otra vuelta o terminar */
        post: operations["postProyectosByIdPaso"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proyectos/requisitos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que la organización pide en cada fase de un proyecto */
        get: operations["getProyectosRequisitos"];
        put?: never;
        /** Pedir algo más en una fase */
        post: operations["postProyectosRequisitos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/proyectos/requisitos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Dejar de pedir algo en una fase */
        delete: operations["deleteProyectosRequisitosById"];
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
    "/api/restricciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los campos que se pueden restringir y cómo están en la organización (propia o heredada) */
        get: operations["getRestricciones"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/restricciones/{recurso}/{campo}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Poner en esta organización el permiso que hace falta para ver o para cambiar un campo */
        put: operations["putRestriccionesByRecursoByCampo"];
        post?: never;
        /** Quitar la restricción que puso esta organización */
        delete: operations["deleteRestriccionesByRecursoByCampo"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/restricciones/mias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los campos que la persona no ve o no puede cambiar en la organización en la que trabaja */
        get: operations["getRestriccionesMias"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/roles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las plantillas y los roles propios que se ven desde la organización (los suyos y los de las de encima) */
        get: operations["getRoles"];
        put?: never;
        /**
         * Crear un rol propio de la organización a partir de una plantilla
         * @description Nadie añade un permiso que no tiene. Los permisos centrales no se añaden.
         */
        post: operations["postRoles"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/roles/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar un rol propio de esta organización (no la plantilla ni el de otra)
         * @description Si alguien lo tiene, quitarle permisos o desactivarlo pide motivo.
         */
        put: operations["putRolesById"];
        post?: never;
        /** Borrar un rol propio que no tiene nadie */
        delete: operations["deleteRolesById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/rondas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Rondas de medida */
        get: operations["getRondas"];
        put?: never;
        /** Crear una ronda */
        post: operations["postRondas"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/rondas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Una ronda con sus puntos en orden y el estado de cada uno
         * @description Las medidas se apuntan en POST /api/puntos/{id}/lecturas.
         */
        get: operations["getRondasById"];
        /** Cambiar una ronda */
        put: operations["putRondasById"];
        post?: never;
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
    "/api/sistema-calidad": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Qué abarca el sistema de calidad y sus procesos */
        get: operations["getSistemaCalidad"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/alcance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Decir qué abarca el sistema de calidad desde una fecha */
        post: operations["postSistemaCalidadAlcance"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/objetivos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Objetivos de calidad, con lo que dice hoy su indicador */
        get: operations["getSistemaCalidadObjetivos"];
        put?: never;
        /** Poner un objetivo de calidad */
        post: operations["postSistemaCalidadObjetivos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/objetivos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar un objetivo de calidad */
        put: operations["putSistemaCalidadObjetivosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/objetivos/{id}/cerrar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Terminar o retirar un objetivo de calidad */
        post: operations["postSistemaCalidadObjetivosByIdCerrar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/procesos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Añadir un proceso */
        post: operations["postSistemaCalidadProcesos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/procesos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar un proceso */
        put: operations["putSistemaCalidadProcesosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/requisitos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Lo que hay que cumplir */
        get: operations["getSistemaCalidadRequisitos"];
        put?: never;
        /** Añadir un requisito */
        post: operations["postSistemaCalidadRequisitos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/requisitos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar un requisito */
        put: operations["putSistemaCalidadRequisitosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/revisiones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Revisiones por la dirección */
        get: operations["getSistemaCalidadRevisiones"];
        put?: never;
        /** Preparar una revisión por la dirección */
        post: operations["postSistemaCalidadRevisiones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/revisiones/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Una revisión por la dirección */
        get: operations["getSistemaCalidadRevisionesById"];
        /** Cambiar una revisión por la dirección */
        put: operations["putSistemaCalidadRevisionesById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/revisiones/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cerrar, reabrir o descartar una revisión por la dirección */
        post: operations["postSistemaCalidadRevisionesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/riesgos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Riesgos y oportunidades */
        get: operations["getSistemaCalidadRiesgos"];
        put?: never;
        /** Añadir un riesgo o una oportunidad */
        post: operations["postSistemaCalidadRiesgos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/riesgos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Un riesgo o una oportunidad */
        get: operations["getSistemaCalidadRiesgosById"];
        /** Cambiar un riesgo o una oportunidad */
        put: operations["putSistemaCalidadRiesgosById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/riesgos/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cerrar o reabrir un riesgo o una oportunidad */
        post: operations["postSistemaCalidadRiesgosByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sistema-calidad/riesgos/{id}/valorar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Valorar otra vez un riesgo o una oportunidad */
        post: operations["postSistemaCalidadRiesgosByIdValorar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/soporte/solicitudes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Solicitudes de acceso propias y de las organizaciones que se administran */
        get: operations["getSoporteSolicitudes"];
        put?: never;
        /**
         * Pedir acceso a una organización
         * @description Solo el rol «soporte». Entre 1 y 72 horas.
         */
        post: operations["postSoporteSolicitudes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/soporte/solicitudes/{id}/resolver": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Autorizar, denegar o revocar un acceso de soporte */
        post: operations["postSoporteSolicitudesByIdResolver"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sugerencias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las sugerencias (todas para quien gestiona; si no, las propias) */
        get: operations["getSugerencias"];
        put?: never;
        /** Enviar una sugerencia */
        post: operations["postSugerencias"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sugerencias/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Estudiar y contestar una sugerencia */
        put: operations["putSugerenciasById"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/sugerencias/{id}/orden": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Convertir la sugerencia en una orden de mejora */
        post: operations["postSugerenciasByIdOrden"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/tareas-automaticas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las tareas automáticas y cómo fue la última vez */
        get: operations["getTareasAutomaticas"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/tareas-automaticas/{tarea}/ejecutar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ejecutar una tarea ahora
         * @description `ok` es falso si ha fallado; el error se ve en la lista.
         */
        post: operations["postTareasAutomaticasByTareaEjecutar"];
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
    "/api/turnos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Los turnos, quién tiene cuál, los cambios y las guardias */
        get: operations["getTurnos"];
        put?: never;
        /** Añadir un turno */
        post: operations["postTurnos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/turnos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Cambiar un turno */
        put: operations["putTurnosById"];
        post?: never;
        /** Quitar un turno */
        delete: operations["deleteTurnosById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/turnos/cambios": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cambiar las horas de una persona un día */
        post: operations["postTurnosCambios"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/turnos/cambios/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar el cambio de un día */
        delete: operations["deleteTurnosCambiosById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/turnos/guardias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Poner una guardia */
        post: operations["postTurnosGuardias"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/turnos/guardias/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Quitar una guardia */
        delete: operations["deleteTurnosGuardiasById"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/turnos/mio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Mis próximas dos semanas */
        get: operations["getTurnosMio"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/turnos/personas/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Poner o quitar el turno de una persona */
        put: operations["putTurnosPersonasById"];
        post?: never;
        delete?: never;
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
         * Cambiar los datos de una persona
         * @description Quien gestiona las personas. Lo de la relación con esta organización (rol aquí, vigencia y ficha profesional) se cambia desde cualquier organización con la que tenga relación; lo de la cuenta, solo desde su organización principal. Nadie se quita a sí mismo el rol de administrador ni se desactiva.
         */
        patch: operations["patchUsuariosById"];
        trace?: never;
    };
    "/api/usuarios/{id}/accesos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Habilitaciones, permisos propios y máquinas de una persona */
        get: operations["getUsuariosByIdAccesos"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}/activos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Las máquinas con las que trabaja una persona (permisos por activo)
         * @description Lista vacía: todas las de la organización.
         */
        put: operations["putUsuariosByIdActivos"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}/baja": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dar de baja una cuenta
         * @description Revoca sesiones, credenciales, relaciones, permisos, alcances y delegaciones; conserva a la persona para el historial. Sus órdenes abiertas aquí y lo que tiene a su cargo pasan a `reasignar_a`.
         */
        post: operations["postUsuariosByIdBaja"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}/cerrar-sesiones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cerrar todas las sesiones abiertas de una persona
         * @description Queda en la auditoría.
         */
        post: operations["postUsuariosByIdCerrarSesiones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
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
    "/api/usuarios/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Activar, suspender o bloquear una cuenta
         * @description Solo desde su organización principal. Fuera de «activa» hace falta un motivo y se cierran sus sesiones.
         */
        post: operations["postUsuariosByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}/habilitaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Las habilitaciones de una persona, con su caducidad */
        put: operations["putUsuariosByIdHabilitaciones"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}/permisos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Permisos propios de una persona, además de los de su rol o quitados de él
         * @description Solo se conceden permisos que tiene quien los da; nadie se cambia los suyos. Un permiso no concedido es una prohibición que prevalece sobre cualquier otra vía. Los temporales caducan solos sin tocar el rol.
         */
        put: operations["putUsuariosByIdPermisos"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}/relacion/baja": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Terminar la relación de una persona con esta organización
         * @description No borra a la persona ni toca sus otras relaciones. La principal no se termina así.
         */
        post: operations["postUsuariosByIdRelacionBaja"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}/relaciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Las relaciones de una persona con las organizaciones que administro
         * @description Las relaciones con otras organizaciones no se enseñan.
         */
        get: operations["getUsuariosByIdRelaciones"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/usuarios/{id}/segundo-factor/restablecer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Quitar el segundo factor a quien ha perdido el móvil
         * @description Cierra sus sesiones. Queda en la auditoría.
         */
        post: operations["postUsuariosByIdSegundoFactorRestablecer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/valoraciones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Cómo va cada proveedor ahora mismo */
        get: operations["getValoraciones"];
        put?: never;
        /** Proponer la valoración de un proveedor */
        post: operations["postValoraciones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/valoraciones/{id}/estado": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Aprobar o descartar una valoración */
        post: operations["postValoracionesByIdEstado"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/valoraciones/de/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Las valoraciones de un proveedor */
        get: operations["getValoracionesDeById"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/valoraciones/modelos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cambiar con qué se valora */
        post: operations["postValoracionesModelos"];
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
    "/api/version": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Versión instalada, compatibilidad, conectores, notas de publicación y lo que está en retirada
         * @description El estado del esquema de la base de datos solo lo ve quien gestiona los ajustes (si no, es null).
         */
        get: operations["getVersion"];
        put?: never;
        post?: never;
        delete?: never;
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
    "/api/yo/preferencias": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Cambiar mis preferencias de presentación
         * @description Solo idioma, tema y densidad. Nada de aquí toca la seguridad.
         */
        put: operations["putYoPreferencias"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/yo/segundo-factor": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Mi segundo factor */
        get: operations["getYoSegundoFactor"];
        put?: never;
        post?: never;
        /**
         * Dejar de usar el segundo factor
         * @description Solo si no es obligatorio para la cuenta.
         */
        delete: operations["deleteYoSegundoFactor"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/yo/segundo-factor/codigos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Códigos de recuperación nuevos
         * @description Los de antes dejan de valer.
         */
        post: operations["postYoSegundoFactorCodigos"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/yo/segundo-factor/confirmar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Activar el segundo factor con el primer código
         * @description Devuelve los códigos de recuperación, que no se vuelven a enseñar, y cierra las demás sesiones.
         */
        post: operations["postYoSegundoFactorConfirmar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/yo/segundo-factor/preparar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Preparar un segundo factor nuevo
         * @description El que hubiera sigue valiendo hasta confirmar el nuevo.
         */
        post: operations["postYoSegundoFactorPreparar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/yo/verificar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Confirmar quién soy para una operación sensible
         * @description Las operaciones sensibles responden 428 si no se ha confirmado en los últimos 10 minutos.
         */
        post: operations["postYoVerificar"];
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
        Accion: {
            amfe: string | null;
            amfe_fila_id: number | null;
            amfe_id: number | null;
            analisis: string | null;
            analisis_id: number | null;
            autoevaluacion: string | null;
            autoevaluacion_id: number | null;
            creado: string;
            /** @description Cómo se sabrá si ha funcionado */
            criterio: string;
            descripcion: string;
            /**
             * @description Si ha evitado que se repita la avería
             * @enum {string}
             */
            eficacia: "" | "eficaz" | "no_eficaz";
            /** @enum {string} */
            estado: "pendiente" | "en_curso" | "hecha" | "descartada";
            fecha_limite: string | null;
            fecha_original: string | null;
            hecha: string | null;
            id: number;
            no_conformidad: string | null;
            no_conformidad_id: number | null;
            prorroga_motivo: string;
            proyecto: string | null;
            proyecto_id: number | null;
            responsable: string | null;
            responsable_id: number | null;
            sgc_revision: string | null;
            sgc_revision_id: number | null;
            sgc_riesgo: string | null;
            sgc_riesgo_id: number | null;
            titulo: string;
        };
        Activo: {
            anio: number | null;
            centro_coste: string | null;
            /** @description Tiempo de ciclo ideal por pieza, en segundos (para el OEE) */
            ciclo_ideal_s: number | null;
            clase: string | null;
            clase_id: number | null;
            /** @description Lo que va en la etiqueta QR */
            codigo: string;
            /** @description Cómo dejarla sin energía, bloqueada y señalizada */
            consignacion: string;
            /** @description Horas de la máquina menos lo que marca su cuentahoras: no es 0 si se lo han cambiado */
            contador_desfase: number;
            /** @enum {string} */
            criticidad: "A" | "B" | "C";
            /**
             * @description El de su última evaluación; null si no se ha evaluado con criterios
             * @enum {string|null}
             */
            criticidad_nivel: "baja" | "media" | "alta" | "critica" | null;
            epis: string;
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
            /** @description Su modelo. El fabricante y el nombre del modelo salen de él */
            modelo_id: number | null;
            nombre: string;
            notas: string;
            /** @description Solo en el GMAO del taller; nunca se envía a la base global */
            numero_serie: string;
            ordenes_abiertas: number;
            padre_codigo: string | null;
            padre_id: number | null;
            proveedor: string | null;
            /** @description Servicio técnico habitual */
            proveedor_id: number | null;
            /** @description Ruta completa de la ubicación («Nave 1 › Torneado») */
            ubicacion: string;
            ubicacion_id: number | null;
            /** @description Euros que costaría una nueva equivalente */
            valor_reposicion: number | null;
            /** @description Sube con cada cambio de la ficha */
            version: number;
        };
        ActivoEntrada: {
            anio?: number | null;
            centro_coste?: string | null;
            /** @description Tiempo de ciclo ideal por pieza, en segundos */
            ciclo_ideal_s?: number | null;
            /** @description Obligatoria al dar de alta. Solo puede faltar al cambiar una máquina de antes que no la tenía */
            clase_id?: number | null;
            codigo: string;
            /** @enum {string} */
            criticidad?: "A" | "B" | "C";
            /** @enum {string} */
            estado?: "servicio" | "parada" | "baja";
            fabricante?: string;
            /**
             * Format: date
             * @description Al cambiar: cuándo pasó; hoy si no se dice
             */
            fecha_cambio?: string;
            /** Format: date */
            fecha_puesta_servicio?: string | null;
            /** Format: date */
            garantia_hasta?: string | null;
            modelo?: string;
            /** @description Su modelo. El fabricante y el nombre del modelo salen de él */
            modelo_id?: number | null;
            /** @description Al cambiar: por qué. Obligatorio si cambia de sitio o de código */
            motivo?: string;
            nombre: string;
            notas?: string;
            /** @description Solo en el GMAO del taller; nunca se envía a la base global */
            numero_serie?: string;
            /** @description La máquina de la que cuelga (árbol de activos) */
            padre_id?: number | null;
            /** @description Servicio técnico habitual */
            proveedor_id?: number | null;
            ubicacion_id?: number | null;
            /** @description Euros que costaría una nueva equivalente */
            valor_reposicion?: number | null;
            /** @description Al cambiar: la versión que se estaba viendo. Si ya no es esa, no se guarda */
            version?: number;
        };
        /**
         * @description Para qué es la organización. Una de producción es siempre «produccion»; las demás son entornos de prueba.
         * @enum {string}
         */
        AmbitoEntorno: "produccion" | "desarrollo" | "pruebas" | "preproduccion" | "formacion" | "simulacion";
        /** @description Respuesta de cualquier ruta cuando algo falla (shared/errors.ts). */
        ApiError: {
            error: string;
        };
        CambioAuditoria: {
            antes: string | null;
            campo: string;
            despues: string | null;
            nombre: string;
            oculto: boolean;
        };
        CampoConector: {
            campo: string;
            max?: number;
            min?: number;
            nombre: string;
            obligatorio?: boolean;
            /** @enum {string} */
            tipo: "entero" | "numero" | "texto" | "fecha" | "si_no";
        };
        /**
         * @description Ajustes que se ponen por organización (ver features/organizaciones/domain/herencia.ts).
         * @enum {string}
         */
        ClaveAjuste: "moneda" | "dias_aviso_caducidad" | "umbral_aprobacion_gasto" | "umbral_aprobacion_compra" | "validar_otra_persona" | "sugerencias_anonimas" | "dias_escalar_calidad" | "riesgo_calidad_medio" | "riesgo_calidad_alto" | "umbral_doble_aprobacion" | "aprobar_planes" | "aprobar_cambios_de_riesgo" | "segundo_factor_para_todos" | "minutos_inactividad";
        Cobertura: {
            /** @enum {string} */
            clase: "contrato" | "garantia";
            /** @description Null si no se pueden ver los costes */
            cuota: number | null;
            cuota_anual: number | null;
            /** @enum {string|null} */
            cuota_cada: "mes" | "trimestre" | "anio" | "unica" | null;
            desde: string;
            /** @enum {integer} */
            desplazamiento: 0 | 1;
            /** @enum {string} */
            estado: "borrador" | "vigente" | "suspendida" | "terminada";
            excluye: string;
            hasta: string | null;
            horas_llegada: number | null;
            horas_solucion: number | null;
            id: number;
            incluye: string;
            /** @enum {integer} */
            mano_obra: 0 | 1;
            /** @description Los códigos de las tres primeras */
            maquinas: string;
            maquinas_total: number;
            max_horas_uso: number | null;
            max_intervenciones: number | null;
            preaviso_dias: number;
            proveedor: string;
            proveedor_id: number;
            referencia: string;
            renueva_meses: number | null;
            /** @enum {integer} */
            repuestos: 0 | 1;
            responsable: string | null;
            responsable_id: number | null;
            /** @enum {string} */
            situacion: "borrador" | "sin_empezar" | "vigente" | "por_vencer" | "agotada" | "suspendida" | "vencida" | "terminada";
            titulo: string;
            /** @description Intervenciones usadas en el periodo en curso */
            usadas: number;
            /** @description Cuándo acaba el periodo en curso */
            vence: string | null;
        };
        CoberturaEntrada: {
            /** @description Las máquinas que cubre */
            activos: number[];
            cuota?: number | null;
            /** @enum {string|null} */
            cuota_cada?: "mes" | "trimestre" | "anio" | "unica" | null;
            desde: string;
            desplazamiento?: boolean;
            excluye?: string;
            hasta?: string | null;
            /** @description En cuántas horas llega desde que se le avisa */
            horas_llegada?: number | null;
            /** @description En cuántas horas lo deja resuelto */
            horas_solucion?: number | null;
            incluye?: string;
            mano_obra?: boolean;
            max_horas_uso?: number | null;
            max_intervenciones?: number | null;
            preaviso_dias?: number;
            proveedor_id: number;
            referencia?: string;
            renueva_meses?: number | null;
            repuestos?: boolean;
            responsable_id?: number | null;
            titulo: string;
        };
        /**
         * @description Si hay que saber el lote o el número de serie de cada pieza
         * @enum {string}
         */
        ControlRepuesto: "no" | "lote" | "serie";
        /** @description Cuánto de cada cosa se copia (o se copiaría) a un entorno de prueba. */
        CopiaEntorno: {
            activos: number;
            almacenes: number;
            existencias: number;
            planes: number;
            puntos: number;
            ubicaciones: number;
        };
        /** @description La credencial de una cuenta técnica. */
        Credencial: {
            /** @description Se enseña una sola vez. Se manda en «Authorization Bearer». */
            credencial: string;
            id: number;
        };
        DerechoUso: {
            /** @description Los módulos que puede incluir un derecho, con los que necesita cada uno. */
            catalogo_modulos: {
                modulo: components["schemas"]["Modulo"];
                nombre: string;
                requiere: components["schemas"]["Modulo"][];
            }[];
            /** @description Las cuotas que valen para la organización (las suyas y las de arriba), con el consumo de cada una. */
            cuotas: {
                aviso: number | null;
                consumo: number;
                de: string;
                duro: boolean;
                limite: number | null;
                metrica: components["schemas"]["MetricaConsumo"];
                /** @enum {string} */
                nivel: "normal" | "aviso" | "lleno";
                nombre: string;
                propia: boolean;
            }[];
            /** @description El derecho que vale hoy (puede venir de una organización de arriba). */
            efectivo: {
                /** @description La organización en la que está puesto. */
                de: string | null;
                /** @enum {string} */
                estado: "sin_derecho" | "vigente" | "gracia" | "caducado" | "por_empezar" | "suspendido";
                /** @description Modalidad de formación o demostración (no cuenta en el consumo ni cambia catálogos comunes). */
                ficticia: boolean;
                fin_gracia: string | null;
                hasta: string | null;
                modalidad: string | null;
                /** @description Los módulos que permite; null, todos. */
                modulos: components["schemas"]["Modulo"][] | null;
                propio: boolean;
            };
            modalidades: {
                codigo: string;
                ficticia: boolean;
                nombre: string;
            }[];
            puede_gestionar: boolean;
            /** @description Las versiones del derecho puesto en esta organización, de la última a la primera. No se cambian. */
            versiones: {
                autor: string | null;
                creado: string;
                desde: string;
                dias_gracia: number;
                efectivo_desde: string;
                /** @enum {string} */
                estado: "activo" | "suspendido";
                hasta: string | null;
                modalidad: string;
                modulos: components["schemas"]["Modulo"][] | null;
                motivo: string;
                /** @enum {string} */
                origen: "contrato" | "prueba" | "convenio" | "interno";
                /** @description Tiene fecha de efecto futura. */
                programada: boolean;
                responsable: string | null;
                version: number;
                vigente: boolean;
            }[];
        };
        /** @description Lo que cambia en un módulo o un ajuste entre dos configuraciones. `null` en un lado: ahí no estaba puesto en la propia organización (se heredaba). */
        DiferenciaConfiguracion: {
            antes: components["schemas"]["PuestoConfiguracion"];
            clave: string;
            despues: components["schemas"]["PuestoConfiguracion"];
            nombre: string;
            /** @enum {string} */
            tipo: "modulo" | "ajuste";
        };
        /**
         * @description Organización real o entorno de prueba con datos copiados de una real.
         * @enum {string}
         */
        Entorno: "produccion" | "prueba";
        EntradaDerecho: {
            /** @description Inicio (AAAA-MM-DD); vacío, hoy. */
            desde?: string;
            dias_gracia?: number;
            /** @description Desde cuándo vale esta versión (hoy o después); vacío, hoy. */
            efectivo_desde?: string;
            /** @enum {string} */
            estado?: "activo" | "suspendido";
            /** @description Fin (AAAA-MM-DD); vacío, sin fin. */
            hasta?: string | null;
            modalidad: string;
            /** @description Los módulos que permite; null, todos. */
            modulos?: components["schemas"]["Modulo"][] | null;
            motivo?: string;
            /** @enum {string} */
            origen?: "contrato" | "prueba" | "convenio" | "interno";
            responsable_id?: number | null;
        };
        /** @description Un lote que entra, o una pieza con su número de serie */
        EntradaLote: {
            /** @description Último día en que se puede usar */
            caduca?: string | null;
            /** @description Con número de serie es siempre 1 */
            cantidad?: number;
            certificado?: string;
            codigo: string;
        };
        /** @description Un repuesto que sirve igual que otro, con lo que hay disponible en la organización. */
        Equivalente: {
            codigo: string;
            descripcion: string;
            disponible: number;
            fabricante: string;
            hueco: string;
            id: number;
            referencia_fabricante: string;
            unidad: string;
        };
        /** @description Código de la tabla maestra de especialidades, o '' si el rol no lleva. */
        Especialidad: string;
        /**
         * @description Estado de la cuenta. Solo una cuenta activa entra; la baja es definitiva.
         * @enum {string}
         */
        EstadoCuenta: "activa" | "suspendida" | "bloqueada" | "baja";
        /** @enum {string} */
        EstadoEventoIntegracion: "pendiente" | "hecho" | "sin_efecto" | "error";
        /** @enum {string} */
        EstadoIntegracion: "activa" | "pausada" | "revocada";
        /** @enum {string} */
        EstadoMaestro: "borrador" | "pendiente" | "activo" | "suspendido" | "obsoleto" | "archivado";
        /**
         * @description Ver features/organizaciones/domain/estados.ts.
         * @enum {string}
         */
        EstadoOrganizacion: "alta" | "prueba" | "activa" | "suspendida" | "baja" | "archivada" | "eliminada";
        /**
         * @description pendiente: ha puesto la contraseña y falta el código. por_configurar: es obligatorio y aún no lo tiene; hasta entonces solo puede configurarlo.
         * @enum {string}
         */
        EstadoSegundoFactor: "no_usa" | "por_configurar" | "pendiente" | "activo";
        /** @description Respuesta de las rutas que crean algo: su id. */
        Id: {
            id: number;
        };
        ImpactoDerecho: {
            /** @description Organizaciones de debajo, sin derecho propio, a las que también afecta. */
            heredan: string[];
            nota: string;
            /** @description Módulos que hoy se pueden usar y con el derecho nuevo no. */
            pierde: {
                /** @description Está activado en la configuración (se usa ahora). */
                activado: boolean;
                modulo: components["schemas"]["Modulo"];
                nombre: string;
            }[];
        };
        Instrumento: {
            /** @enum {string} */
            aptitud: "apto" | "restringido" | "pendiente" | "vencido" | "no_apto" | "fuera_servicio" | "retirado";
            cada_meses: number;
            cada_motivo: string;
            clase: string;
            codigo: string;
            custodio: string | null;
            custodio_id: number | null;
            error_maximo: number;
            es_patron: number;
            /** @enum {string} */
            estado: "en_uso" | "fuera_servicio" | "retirado";
            estado_motivo: string;
            id: number;
            incertidumbre_maxima: number | null;
            magnitud: string;
            magnitud_nombre: string;
            motivo: string;
            nombre: string;
            numero_serie: string;
            rango_max: number | null;
            rango_min: number | null;
            /** @enum {string} */
            regla: "simple" | "guarda";
            repuesto: string | null;
            repuesto_id: number | null;
            resolucion: number | null;
            restriccion: string;
            ubicacion: string | null;
            ubicacion_id: number | null;
            unidad: string;
            vence: string | null;
        };
        /** @enum {string} */
        ListaMaestra: "especialidades" | "familias" | "magnitudes" | "sintomas" | "modos" | "mecanismos" | "causas" | "deteccion" | "reparaciones" | "riesgos" | "epis" | "unidades" | "inspecciones" | "monedas" | "modalidades_uso" | "centros_coste" | "motivos_externalizacion" | "habilitaciones" | "tipologias" | "niveles_organizacion";
        /** @enum {string} */
        MetricaConsumo: "personas" | "maquinas" | "cuentas_tecnicas" | "almacenamiento";
        ModeloEntrada: {
            activo?: boolean;
            clase_id: number;
            fabricante: string;
            masa_kg?: number | null;
            nombre: string;
            notas?: string;
            /** @description Si no llega, no se tocan */
            planes?: {
                antelacion_dias?: number;
                cada_horas?: number | null;
                especialidad?: string;
                evita?: string;
                /** @enum {integer} */
                fija?: 0 | 1;
                /** @enum {string} */
                frecuencia_tipo: "dias" | "meses" | "horas";
                frecuencia_valor: number;
                gama_id?: number | null;
                /** @description El que ya tenía, para poder cambiarle el nombre. Sin él, se busca por el título */
                id?: number;
                instrucciones?: string;
                margen_dias?: number;
                /** @enum {string} */
                origen?: "" | "fabricante" | "norma" | "experiencia" | "analisis" | "contrato";
                titulo: string;
            }[];
            potencia_kw?: number | null;
            presion_bar?: number | null;
            recorrido_x_mm?: number | null;
            recorrido_y_mm?: number | null;
            recorrido_z_mm?: number | null;
            /** @description Si no llega, no se tocan */
            repuestos?: {
                cantidad: number;
                repuesto_id: number;
            }[];
            tension_v?: number | null;
            valor_reposicion?: number | null;
            velocidad_max_rpm?: number | null;
        };
        /**
         * @description Módulos que se activan por organización (ver features/organizaciones/domain/herencia.ts).
         * @enum {string}
         */
        Modulo: "preventivo" | "correctivo" | "plan" | "rondas" | "almacen" | "proveedores" | "externos" | "costes" | "produccion" | "mejora" | "indicadores" | "sugerencias";
        NoConformidad: {
            acciones_abiertas: number;
            activo_codigo: string | null;
            activo_id: number | null;
            cerrada: string | null;
            detectada: string;
            /** @enum {string} */
            estado: "abierta" | "cerrada" | "duplicada";
            fecha_objetivo: string | null;
            /** @enum {string|null} */
            gravedad: "menor" | "mayor" | "critica" | null;
            id: number;
            /** @enum {string} */
            origen: "trabajo" | "recepcion" | "proveedor" | "medicion" | "auditoria" | "cliente" | "otro";
            responsable: string | null;
            responsable_id: number | null;
            titulo: string;
        };
        ObjetivoIndicador: {
            desde: string;
            indicador: string;
            limite: number | null;
            meta: number;
            motivo: string;
        };
        /** @description Respuesta de las rutas que solo confirman que se ha hecho. */
        Ok: {
            /** @constant */
            ok: true;
        };
        /** @description Un proveedor al que se le puede comprar un repuesto, con la marca y la referencia que sirve, su precio, su plazo y el lote en que lo vende. */
        OpcionCompra: {
            /** @description Porcentaje de pedidos de este proveedor que llegaron en fecha */
            a_tiempo_pct: number | null;
            habitual: boolean;
            id: number;
            lote: number;
            marca: string;
            /** @description El de esta opción o, si no tiene, el pactado con el proveedor */
            plazo_dias: number | null;
            /** @description El apuntado en esta opción (null si se usa el del proveedor) */
            plazo_propio: number | null;
            /** @description Pactado o de tarifa; null si no se sabe */
            precio: number | null;
            proveedor: string;
            proveedor_id: number;
            referencia_fabricante: string;
            referencia_proveedor: string;
            ultima_compra: string | null;
            /** @description Lo que se le pagó la última vez por este repuesto */
            ultimo_precio: number | null;
        };
        /** @enum {string} */
        OperacionMasiva: "personas.suspender" | "personas.reactivar" | "activos.criticidad" | "activos.trasladar";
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
            /**
             * @description Quién la hace: personal propio, un proveedor o los dos
             * @enum {string}
             */
            ejecucion: "interna" | "externa" | "mixta";
            elemento_id: number | null;
            especialidad: string;
            /** @enum {string} */
            estado: "aviso" | "pendiente" | "asignada" | "en_curso" | "en_espera" | "terminada" | "cerrada" | "cancelada";
            /** @description Día en que se hará, en el plan semanal */
            fecha_programada: string | null;
            fin: string | null;
            gama_id: number | null;
            gasto_aprobado: string | null;
            gasto_aprobado_por: string | null;
            gasto_aprobado_por_id: number | null;
            /** @description Cuándo se rechazó el gasto del proveedor (null si no está rechazado) */
            gasto_rechazado: string | null;
            gasto_rechazado_por: string | null;
            gasto_rechazado_por_id: number | null;
            gasto_rechazo_motivo: string | null;
            horas_estimadas: number | null;
            horas_parada: number | null;
            horas_trabajo: number | null;
            /** @description Horas de uso de la máquina cuando se avisó de la avería */
            horas_uso_fallo: number | null;
            id: number;
            inicio: string | null;
            /**
             * @description Quien avisó dijo que la máquina no puede trabajar
             * @enum {integer}
             */
            maquina_parada: 0 | 1;
            mecanismo: string | null;
            /**
             * @description UNE-EN 13306:2018: correctivo inmediato o diferido; preventivo sistemático, condicional o predictivo
             * @enum {string}
             */
            modalidad: "inmediato" | "diferido" | "sistematico" | "condicional" | "predictivo" | "";
            modo: string | null;
            motivo_externalizacion: string | null;
            /**
             * @description Permiso de trabajo que pide (Ley 31/1995, RD 614/2001, RD 1215/1997)
             * @enum {string}
             */
            permiso: "" | "caliente" | "altura" | "confinado" | "electrico";
            permiso_autorizado: string | null;
            plan_id: number | null;
            presupuesto_externo: number | null;
            prioridad: number;
            proveedor: string | null;
            proveedor_id: number | null;
            /** @description Punto de medida que generó la orden condicional o predictiva */
            punto_id: number | null;
            /** @enum {string} */
            resultado_inspeccion: "" | "favorable" | "condicionada" | "desfavorable";
            /**
             * @description Quien avisó dijo que hay peligro para alguien o para el medio ambiente
             * @enum {integer}
             */
            riesgo: 0 | 1;
            /** @description Cuándo se confirmaron la consignación y los EPI al empezar */
            seguridad_confirmada: string | null;
            solicitante: string | null;
            solicitante_id: number | null;
            tareas_hechas: number;
            tareas_total: number;
            /** @enum {string} */
            tipo: "correctiva" | "preventiva" | "mejora";
            /** @description Si sale de un plan de inspección obligatoria, su tipo */
            tipo_inspeccion: string | null;
            tipo_reparacion: string | null;
            tipo_reparacion_nombre: string | null;
            titulo: string;
            trabajo_realizado: string;
            /** @description Cuándo vence lo siguiente que hay que hacer, si la organización ha puesto plazos (UTC) */
            vence: string | null;
        };
        /** @description El contrato o la garantía de una orden y los que cubrían la máquina el día en que se creó */
        OrdenCobertura: {
            /** @enum {string|null} */
            alcance: "total" | "parcial" | "no" | null;
            /** @enum {string|null} */
            clase: "contrato" | "garantia" | null;
            garantia_ficha: string | null;
            id: number | null;
            motivo: string;
            posibles: {
                /** @enum {string} */
                clase: "contrato" | "garantia";
                /** @enum {integer} */
                desplazamiento: 0 | 1;
                excluye: string;
                id: number;
                /** @enum {integer} */
                mano_obra: 0 | 1;
                proveedor: string;
                proveedor_id: number;
                /** @enum {integer} */
                repuestos: 0 | 1;
                titulo: string;
                vence: string | null;
            }[];
            proveedor: string | null;
            titulo: string | null;
        };
        /**
         * @description Lo que puede hacer una persona (ver features/usuarios/domain/roles.ts).
         * @enum {string}
         */
        Permiso: "usuarios.gestionar" | "ajustes.gestionar" | "activos.ver" | "activos.editar" | "uso.registrar" | "ordenes.ver_todas" | "ordenes.avisar" | "ordenes.planificar" | "ordenes.ejecutar" | "preventivo.ver" | "preventivo.gestionar" | "documentos.ver" | "documentos.editar" | "documentos.aprobar" | "taxonomia.ver" | "indicadores.ver" | "maestros.gestionar" | "proveedores.ver" | "almacen.ver" | "almacen.consumir" | "almacen.gestionar" | "preventivo.medir" | "costes.ver" | "costes.gestionar" | "produccion.registrar" | "sugerencias.enviar" | "sugerencias.gestionar" | "compras.aprobar" | "organizaciones.gestionar" | "auditoria.ver" | "panel.ver" | "catalogos.gestionar" | "derechos.gestionar";
        /** @description Una persona vista desde una organización. La identidad y la cuenta son comunes; el rol y la ficha profesional (teléfono, puesto, email de contacto, funciones y notas) son los de su relación con esta organización. */
        Persona: {
            /** @enum {integer} */
            activo: 0 | 1;
            /** @description Euros por hora de trabajo */
            coste_hora: number | null;
            email: string;
            email_contacto: string;
            especialidad: components["schemas"]["Especialidad"];
            estado_cuenta: components["schemas"]["EstadoCuenta"];
            finalidad: string;
            funciones: string;
            /** @description Horas de trabajo por semana, para el plan semanal */
            horas_semana: number;
            id: number;
            nombre: string;
            notas: string;
            /** @description La organización de su relación principal */
            organizacion_id: number;
            /**
             * @description 1 si esta es su organización principal
             * @enum {integer}
             */
            principal: 0 | 1;
            puesto: string;
            /** @enum {string} */
            relacion_estado: "activa" | "baja";
            /** @description Fin de la relación con esta organización (UTC), si caduca. */
            relacion_hasta: string | null;
            responsable_id: number | null;
            rol: components["schemas"]["Rol"];
            /** @description Su rol propio en esta organización, si tiene uno (el rol es su plantilla). */
            rol_propio_id: number | null;
            /** @enum {integer} */
            tecnica: 0 | 1;
            telefono: string;
            /** @description Código de la tipología (tabla maestra). No da permisos. */
            tipologia: string;
            ultima_conexion: string | null;
            /** @description La cuenta deja de valer en este momento (UTC). Obligatorio para el personal externo. */
            vigente_hasta: string | null;
        };
        Plan: {
            /** @enum {integer} */
            activo: 0 | 1;
            activo_codigo: string;
            activo_id: number;
            activo_nombre: string;
            /** @description Días antes de que toque en que se crea la orden */
            antelacion_dias: number;
            aplazado_a: string | null;
            /** @description En uno por calendario, también cada estas horas de uso. Toca con lo que llegue antes */
            cada_horas: number | null;
            especialidad: string;
            /** @description Qué día llegará a las horas que toca, al ritmo de uso de los últimos tres meses */
            estimada: string | null;
            /** @description Qué avería o qué daño se quiere evitar */
            evita: string;
            /**
             * @description Cuenta desde la fecha que tocaba, no desde el día en que se hizo
             * @enum {integer}
             */
            fija: 0 | 1;
            /** @enum {string} */
            frecuencia_tipo: "dias" | "meses" | "horas";
            frecuencia_valor: number;
            gama: string | null;
            gama_id: number | null;
            /** @description Fechas (AAAA-MM-DD) en que se terminaron sus órdenes en los últimos 13 meses, para el plan anual */
            hechas?: string[];
            horas_estimadas: number | null;
            horas_uso: number;
            id: number;
            instrucciones: string;
            /** @description Días después de que toque en que todavía vale hacerlo */
            margen_dias: number;
            /** @description El modelo de su máquina */
            modelo: string | null;
            modelo_id: number | null;
            normativa: string | null;
            orden_abierta: number | null;
            /** @enum {string} */
            origen: "" | "fabricante" | "norma" | "experiencia" | "analisis" | "contrato";
            /** @description La plantilla de la que sale */
            plantilla_id: number | null;
            /** @enum {integer} */
            por_aprobar: 0 | 1;
            proveedor: string | null;
            proveedor_id: number | null;
            proxima_fecha: string | null;
            proximas_horas: number | null;
            /** @description Inspección obligatoria por ley, si lo es */
            tipo_inspeccion: string | null;
            tipo_inspeccion_nombre: string | null;
            titulo: string;
            ultima_fecha: string;
            ultimas_horas: number;
            ultimo_resultado: string | null;
            vencido: boolean;
            /** @description 0, si es nuevo y no lo ha aprobado nadie */
            version: number;
        };
        PlanEntrada: {
            activo?: boolean;
            antelacion_dias?: number;
            cada_horas?: number | null;
            /** @description El día desde el que vale el cambio. Sin él, en cuanto se aprueba */
            desde?: string | null;
            especialidad?: string;
            evita?: string;
            fija?: boolean;
            /** @enum {string} */
            frecuencia_tipo: "dias" | "meses" | "horas";
            frecuencia_valor: number;
            gama_id?: number | null;
            instrucciones?: string;
            margen_dias?: number;
            /** @description Por qué se cambia, se para o se pone en uso */
            motivo?: string;
            /** @enum {string} */
            origen?: "" | "fabricante" | "norma" | "experiencia" | "analisis" | "contrato";
            proveedor_id?: number | null;
            tipo_inspeccion?: string | null;
            titulo: string;
            /** Format: date */
            ultima_fecha?: string;
            ultimas_horas?: number;
        };
        /** @description Preferencias personales de presentación. Lo que no está aquí no se puede cambiar. */
        Preferencias: {
            /** @enum {string} */
            densidad?: "normal" | "compacta";
            /** @enum {string} */
            idioma?: "es" | "ca" | "en";
            /** @enum {string} */
            tema?: "sistema" | "claro" | "oscuro";
        };
        Proveedor: {
            /** @enum {integer} */
            activo: 0 | 1;
            alcance_homologacion: string;
            codigo: string;
            contacto: string;
            direccion: string;
            email: string;
            homologacion_vigente: boolean;
            /** @enum {integer} */
            homologado: 0 | 1;
            homologado_hasta: string | null;
            id: number;
            intervenciones: number;
            nif: string;
            nombre: string;
            notas: string;
            /** @description Importe mínimo por pedido, en euros sin IVA */
            pedido_minimo: number | null;
            pedidos: number;
            /** @description Plazo de entrega pactado */
            plazo_entrega_dias: number | null;
            repuestos: number;
            telefono: string;
            /** @enum {string} */
            tipo: "repuestos" | "servicio_tecnico" | "fabricante" | "subcontrata" | "otros";
            web: string;
        };
        /** @description Lo puesto en la propia organización (un módulo activado o no, o el valor de un ajuste), o null si se hereda. */
        PuestoConfiguracion: {
            obligatorio: boolean;
            valor: boolean | string;
        } | null;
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
            /** @description Valores de las últimas seis medidas vigentes, de la más antigua a la más reciente */
            ultimas_medidas?: number[];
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
            /** @enum {string} */
            clase: "repuesto" | "consumible" | "herramienta" | "instrumento" | "epi";
            codigo: string;
            control: components["schemas"]["ControlRepuesto"];
            /** @enum {integer} */
            critico: 0 | 1;
            descripcion: string;
            /** @description Lo que falta por llegar de los pedidos enviados o recibidos en parte */
            en_camino?: number;
            /** @description Lo que ha llegado y falta por revisar. No cuenta en las existencias */
            en_revision: number;
            /** @description Cuál es de la lista de EPI */
            epi: string | null;
            existencias: number;
            /** @description Sin contar las de consigna ni las de terceros */
            existencias_propias: number;
            fabricante: string;
            familia: string | null;
            familia_nombre: string | null;
            /** @description El hueco del almacén donde hay más existencias */
            hueco?: string;
            id: number;
            /** @description Fecha prevista de ese pedido */
            llega?: string | null;
            /**
             * @description Por debajo del stock crítico, del de seguridad, en el punto de pedido o bien
             * @enum {string}
             */
            nivel: "critico" | "seguridad" | "pedir" | "ok";
            notas: string;
            /** @description El pedido abierto que llega antes con este repuesto */
            pedido_en_camino?: number | null;
            /** @description Precio medio ponderado, en euros */
            precio: number;
            proveedor: string | null;
            proveedor_id: number | null;
            proxima_calibracion: string | null;
            punto_efectivo: number;
            punto_pedido: number | null;
            referencia_fabricante: string;
            referencia_proveedor: string;
            /** @description Reservado para órdenes abiertas y aún no sacado */
            reservado: number;
            /** @enum {integer} */
            revisar_al_recibir: 0 | 1;
            /** @description Lo que tiene que haber siempre; por debajo, alarma */
            stock_critico: number;
            stock_maximo: number | null;
            stock_minimo: number;
            talla: string;
            unidad: string;
            valor: number;
            /** @description Cada cuántos meses se cambia, según el fabricante */
            vida_meses: number | null;
        };
        RespuestaEvento: {
            estado: components["schemas"]["EstadoEventoIntegracion"];
            id: number;
            intentos: number;
            repetido: boolean;
            resultado: string;
        };
        ResultadoBusqueda: {
            /** @description Su código o su número; vacío si no tiene. */
            codigo: string;
            /** @description Lo que ayuda a distinguirlo: la máquina de una orden, la ubicación de una máquina… */
            detalle: string;
            /** @description La pantalla que lo abre, sin la base de la aplicación. */
            enlace: string;
            /** @description Su estado («en_curso», «parada», «baja»…); vacío si no hay nada que decir. */
            estado: string;
            id: number;
            tipo: components["schemas"]["TipoResultado"];
            titulo: string;
        };
        /** @description Lo que pasó con un cambio de la configuración: aplicado (con la versión que crea) o guardado para después (pendiente de aprobación, o aprobado y programado para su fecha). */
        ResultadoCambioConfiguracion: {
            /** @constant */
            ok: true;
            pendiente: {
                /** @enum {string} */
                estado: "pendiente" | "aprobado";
                id: number;
            } | null;
            /** @description La versión creada, si se aplicó ya */
            version: number | null;
        };
        /** @description El informe previo de una carga y, si se ha consolidado, su conciliación. Cada problema dice su clase: dato (un valor no válido), duplicado (el código se repite en la hoja o ya existe) o referencia (un desplegable con un valor que no existe). */
        ResultadoImportacion: {
            /** @description Después de consolidar, cuántas de las creadas se han vuelto a encontrar y qué códigos faltan */
            conciliacion: {
                encontradas: number;
                esperadas: number;
                faltan: string[];
            } | null;
            creadas: number;
            errores: {
                error: string;
                /** @description Fila de la hoja (la 1 es la de los títulos) */
                fila: number;
                /** @enum {string} */
                tipo: "dato" | "duplicado" | "referencia";
            }[];
            /** @description La importación guardada, si se ha consolidado */
            importacion_id: number | null;
            resumen: {
                datos: number;
                duplicados: number;
                referencias: number;
            };
            total: number;
            validas: number;
        };
        /** @description Lo copiado por una transferencia y su conciliación: lo que hay en el destino tiene que coincidir con el manifiesto, y el origen no tiene que haber cambiado. */
        ResultadoTransferencia: {
            conciliacion: {
                coincide: boolean;
                encontrado: components["schemas"]["CopiaEntorno"];
                origen_intacto: boolean;
            };
            copiado: components["schemas"]["CopiaEntorno"];
        };
        /**
         * @description Ver features/usuarios/domain/roles.ts.
         * @enum {string}
         */
        Rol: "administrador" | "responsable" | "tecnico" | "operador" | "consulta" | "soporte" | "plataforma";
        TiempoProveedor: {
            /** @description Sin lo que ha esperado por culpa nuestra */
            cuentan: number;
            /** @enum {string|null} */
            estado: "en_plazo" | "a_tiempo" | "tarde" | null;
            /** @description Desde el aviso hasta que lo hizo, o hasta ahora */
            horas: number;
            pactadas: number | null;
        };
        /**
         * @description Lo que encuentra la búsqueda general.
         * @enum {string}
         */
        TipoResultado: "maquina" | "orden" | "repuesto" | "pedido" | "proveedor" | "plan" | "gama" | "punto" | "ronda" | "persona" | "analisis" | "sugerencia" | "documentacion" | "documento";
        /** @description Si acaba a la hora de empezar o antes, sigue hasta el día siguiente */
        TramoHorario: {
            /** @description HH:MM */
            a: string;
            /** @description HH:MM */
            de: string;
        };
        /** @description La persona que ha entrado, con la lista de lo que puede hacer. */
        Yo: {
            /** @description Solo ve algunas máquinas (permisos por activo). */
            activos_limitados: boolean;
            /** @enum {integer} */
            debe_cambiar_contrasena: 0 | 1;
            /** @description El derecho de uso que vale hoy en la organización. sin_derecho: no hay ninguno (no se restringe nada); gracia: ha pasado el fin pero aún se trabaja; caducado, suspendido o por_empezar: solo lectura. */
            derecho: {
                /** @enum {string} */
                estado: "sin_derecho" | "vigente" | "gracia" | "caducado" | "por_empezar" | "suspendido";
                ficticia: boolean;
                fin_gracia: string | null;
                hasta: string | null;
                modalidad: string | null;
            };
            email: string;
            /** @description Si está designada para una emergencia en esta organización y hasta cuándo la tiene activada. */
            emergencia: {
                designada: boolean;
                hasta: string | null;
            };
            especialidad: components["schemas"]["Especialidad"];
            id: number;
            /** @description Los módulos activados en la organización. */
            modulos: components["schemas"]["Modulo"][];
            nombre: string;
            /** @description La organización en la que trabaja ahora, o null si no puede entrar en ninguna. */
            organizacion: {
                ambito: components["schemas"]["AmbitoEntorno"];
                codigo: string;
                entorno: components["schemas"]["Entorno"];
                estado: components["schemas"]["EstadoOrganizacion"];
                id: number;
                nombre: string;
                solo_lectura: boolean;
            } | null;
            /** @description Las organizaciones en las que puede trabajar, para cambiar de una a otra. */
            organizaciones: {
                ambito: components["schemas"]["AmbitoEntorno"];
                entorno: components["schemas"]["Entorno"];
                estado: components["schemas"]["EstadoOrganizacion"];
                id: number;
                nombre: string;
                ruta: string;
            }[];
            permisos: components["schemas"]["Permiso"][];
            preferencias: components["schemas"]["Preferencias"];
            rol: components["schemas"]["Rol"];
            /** @description El rol de su relación con la organización en la que trabaja ahora (puede ser distinto en cada una). */
            rol_aqui: components["schemas"]["Rol"];
            rol_nombre: string;
            segundo_factor: components["schemas"]["EstadoSegundoFactor"];
            /** @description Entra con un acceso de soporte (solo lectura, auditado). */
            soporte: boolean;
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
    getAcciones: {
        parameters: {
            query?: {
                /** @description Solo pendientes o en curso */
                abiertas?: "1";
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
                    "application/json": components["schemas"]["Accion"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAcciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    amfe_fila_id?: number | null;
                    analisis_id?: number | null;
                    autoevaluacion_id?: number | null;
                    criterio?: string;
                    descripcion?: string;
                    fecha_limite?: string | null;
                    no_conformidad_id?: number | null;
                    proyecto_id?: number | null;
                    responsable_id?: number | null;
                    sgc_revision_id?: number | null;
                    sgc_riesgo_id?: number | null;
                    titulo: string;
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
    putAccionesById: {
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
                    descripcion?: string;
                    /** @enum {string} */
                    eficacia?: "" | "eficaz" | "no_eficaz";
                    /** @enum {string} */
                    estado?: "pendiente" | "en_curso" | "hecha" | "descartada";
                    fecha_limite?: string | null;
                    prorroga_motivo?: string;
                    responsable_id?: number | null;
                    titulo?: string;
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
                    "application/json": components["schemas"]["Activo"] & {
                        habilitaciones: {
                            codigo: string;
                            nombre: string;
                        }[];
                        hijos: {
                            codigo: string;
                            id: number;
                            nombre: string;
                        }[];
                        personas_habilitadas: {
                            caduca: string | null;
                            nombre: string;
                            usuario_id: number;
                        }[];
                        riesgos: {
                            codigo: string;
                            nombre: string;
                        }[];
                    };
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
    postActivosByIdBaja: {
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
                    /** @description Se sabe que tiene órdenes sin acabar o máquinas que forman parte de ella */
                    con_pendientes?: boolean;
                    /** @description Qué se hace con ella: venta, desguace, almacén… */
                    destino: string;
                    /**
                     * Format: date
                     * @description Cuándo; hoy si no se dice
                     */
                    fecha?: string;
                    motivo: string;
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
    postActivosByIdContador: {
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
                    /** @description Lo que marcaba el viejo */
                    final: number;
                    /** @description Lo que marca el nuevo */
                    inicial: number;
                    motivo: string;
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
    getActivosByIdCriticidad: {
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
                        evidencias: string;
                        id: number;
                        media: number;
                        /** @enum {string} */
                        nivel: "baja" | "media" | "alta" | "critica";
                        persona: string | null;
                        /** @description Los criterios que por sí solos la hacen crítica */
                        por_veto: string;
                        puntos: {
                            clave: string;
                            nombre: string;
                            peso: number;
                            puntos: number;
                        }[];
                        revisar: string | null;
                        /** @description La de los criterios */
                        version: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postActivosByIdCriticidad: {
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
                    evidencias: string;
                    /** @description Los puntos de cada criterio, de 1 a 5, por su clave */
                    puntos: {
                        [key: string]: number;
                    };
                    /** Format: date */
                    revisar?: string | null;
                    /** @description La de los criterios que se están viendo */
                    version: number;
                };
            };
        };
        responses: {
            /** @description Evaluada */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {string} */
                        criticidad: "A" | "B" | "C";
                        media: number;
                        /** @enum {string} */
                        nivel: "baja" | "media" | "alta" | "critica";
                        por_veto: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getActivosByIdEventos: {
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
                        antes: string;
                        creado: string;
                        despues: string;
                        fecha: string;
                        id: number;
                        motivo: string;
                        persona: string | null;
                        /** @enum {string} */
                        tipo: "alta" | "traslado" | "codigo" | "conjunto" | "criticidad" | "estado" | "contador" | "baja" | "reactivacion";
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putActivosByIdHabilitaciones: {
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
                    personas: {
                        caduca?: string | null;
                        usuario_id: number;
                    }[];
                    tipos: string[];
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
    postActivosByIdModelo: {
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
                        planes: number;
                        repuestos: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getActivosByIdPendientes: {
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
                        ordenes: number;
                        partes: number;
                        planes: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getActivosByIdPiezas: {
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
                        codigo: string;
                        id: number;
                        /** @description 0 la máquina, 1 lo que forma parte de ella… */
                        nivel: number;
                        nombre: string;
                        piezas: {
                            cantidad: number;
                            codigo: string;
                            descripcion: string;
                            /** @description Lo que hay ahora en los almacenes */
                            existencias: number;
                            funcion: string;
                            notas: string;
                            posicion: string;
                            repuesto_id: number;
                            unidad: string;
                        }[];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putActivosByIdPiezas: {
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
                    piezas: {
                        cantidad: number;
                        funcion?: string;
                        notas?: string;
                        posicion?: string;
                        repuesto_id: number;
                    }[];
                    /** @description La de la máquina */
                    version: number;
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
    postActivosByIdReactivar: {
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
                    /**
                     * Format: date
                     * @description Cuándo; hoy si no se dice
                     */
                    fecha?: string;
                    motivo: string;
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
    putActivosByIdSeguridad: {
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
                    consignacion?: string;
                    epis?: string;
                    riesgos?: string[];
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
    getActivosByIdTecnica: {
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
                        /** @description Valores que ya no se piden así; se conservan como se escribieron */
                        anteriores: {
                            nombre: string;
                            /** @enum {string} */
                            tipo: "texto" | "numero" | "fecha" | "si_no" | "opcion";
                            unidad: string;
                            valor: string;
                        }[];
                        campos: {
                            ayuda: string;
                            /** @description Su nombre interno; vacío si es nuevo */
                            clave: string;
                            decimales: number;
                            /** @description El de la ficha de su modelo */
                            del_modelo: string | null;
                            /** @enum {string} */
                            estado: "valor" | "desconocido" | "no_aplica" | "pendiente";
                            maximo: number | null;
                            minimo: number | null;
                            nombre: string;
                            opciones: string[];
                            /** @enum {string} */
                            tipo: "texto" | "numero" | "fecha" | "si_no" | "opcion";
                            unidad: string;
                            valor: string | null;
                        }[];
                        /** @description La de los datos que se piden a su clase */
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putActivosByIdTecnica: {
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
                    valores: {
                        clave: string;
                        /** @enum {string} */
                        estado: "valor" | "desconocido" | "no_aplica" | "pendiente";
                        valor?: string | null;
                    }[];
                    version: number;
                    /** @description La versión de la máquina que se estaba viendo */
                    version_ficha: number;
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
                    horas?: number;
                    /** @description Lo que marca el contador de horas: se apuntan las horas que ha avanzado */
                    lectura_contador?: number;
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
    getActivosByIdUsos: {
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
                        apuntadas: number;
                        correccion: string;
                        fecha: string;
                        horas: number;
                        id: number;
                        lectura: number | null;
                        persona: string | null;
                        trabajo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postActivosByIdUsosByUsoCorregir: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                uso: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Las buenas */
                    horas: number;
                    motivo: string;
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
                        horas_uso: number;
                        /** @description Planes por horas en uso, que cambian de fecha */
                        planes: number;
                    };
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
    getAdjuntos: {
        parameters: {
            query?: {
                entidad?: "orden" | "activo" | "revision" | "control" | "no_conformidad" | "auditoria" | "calibracion" | "proyecto";
                id?: number;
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
                        /** @enum {string|null} */
                        firma: "vale" | "no_vale" | null;
                        firma_nota: string;
                        firmado: string | null;
                        firmado_por: string | null;
                        /** @description SHA-256 del archivo; null si se subió antes de guardarla y aún no se ha abierto. */
                        huella: string | null;
                        id: number;
                        nombre: string;
                        /** @description Por qué no se puede abrir; vacío si se puede. */
                        retenido: string;
                        subido_por: string | null;
                        subido_por_id: number | null;
                        tamano: number;
                        tipo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAdjuntos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description El archivo en base64; como mucho 1,5 MB */
                    datos: string;
                    /** @enum {string} */
                    entidad: "orden" | "activo" | "revision" | "control" | "no_conformidad" | "auditoria" | "calibracion" | "proyecto";
                    entidad_id: number;
                    nombre: string;
                    /** @enum {string} */
                    tipo: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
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
                        id: number;
                        /** @description Por qué se ha retenido; vacío si se puede abrir. */
                        retenido: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAdjuntosById: {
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
                    "application/pdf": string;
                    "image/jpeg": string;
                    "image/png": string;
                    "image/webp": string;
                };
            };
            /** @description Es el que ya tiene el navegador (`If-None-Match`) */
            304: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            default: components["responses"]["Error"];
        };
    };
    deleteAdjuntosById: {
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
    postAdjuntosByIdFirmas: {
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
                    huella: string;
                    nota?: string;
                    /** @enum {string} */
                    resultado: "vale" | "no_vale";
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
    postAdjuntosByIdLiberar: {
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
                    motivo: string;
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
                        /** @description Los códigos nuevos del catálogo común los valida otra persona. */
                        validar_maestros: boolean;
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
                    /** @description Si no llega, se deja como está. */
                    validar_maestros?: boolean;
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
                        propietario: string | null;
                        propietario_id: number | null;
                        /** @enum {string} */
                        tipo: "propio" | "consigna" | "terceros";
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
                    propietario_id?: number | null;
                    /** @enum {string} */
                    tipo?: "propio" | "consigna" | "terceros";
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
                    propietario_id?: number | null;
                    /** @enum {string} */
                    tipo?: "propio" | "consigna" | "terceros";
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
    getAlmacenCompra: {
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
                        lineas: {
                            cantidad_sugerida: number;
                            codigo: string;
                            critico: number;
                            descripcion: string;
                            /** @description Días que dura lo disponible al consumo de los últimos 12 meses */
                            dias_cobertura: number | null;
                            disponible: number;
                            /** @description Solo los que tienen algo disponible */
                            equivalentes: components["schemas"]["Equivalente"][];
                            existencias: number;
                            familia_nombre: string | null;
                            nivel: string;
                            opciones: components["schemas"]["OpcionCompra"][];
                            precio_medio: number;
                            punto_efectivo: number;
                            repuesto_id: number;
                            unidad: string;
                        }[];
                        /** @description Los proveedores que salen en alguna opción */
                        proveedores: {
                            a_tiempo_pct: number | null;
                            /** @description Un pedido en borrador con este proveedor, al que se añadiría lo que se prepare */
                            borrador_id: number | null;
                            id: number;
                            nombre: string;
                            pedido_minimo: number | null;
                            plazo_entrega_dias: number | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenCompra: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    lineas: {
                        cantidad: number;
                        precio?: number | null;
                        proveedor_id: number;
                        repuesto_id: number;
                    }[];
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
                        pedidos: {
                            id: number;
                            lineas: number;
                            nuevo: boolean;
                            proveedor: string;
                            proveedor_id: number;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAlmacenLotesById: {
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
                    caduca: string | null;
                    certificado: string;
                    /** @description Por qué no se puede usar. Vacío, se puede */
                    retirado: string;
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
                        /** @enum {integer} */
                        corregido: 0 | 1;
                        /** @description El movimiento que este deja sin efecto */
                        corrige_id: number | null;
                        creado: string;
                        id: number;
                        lote: string | null;
                        orden_id: number | null;
                        pedido_id: number | null;
                        precio: number;
                        recuento_id: number | null;
                        repuesto: string;
                        repuesto_codigo: string;
                        repuesto_id: number;
                        /** @enum {string} */
                        tipo: "entrada" | "salida" | "devolucion" | "devolucion_proveedor" | "prestamo" | "ajuste" | "traslado";
                        unidad: string;
                        usuario: string | null;
                        usuario_id: number | null;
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
                    lote_id?: number | null;
                    /** @description Obligatorio si el repuesto se lleva por lotes o series. Suman la cantidad */
                    lotes?: components["schemas"]["EntradaLote"][];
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
    postAlmacenMovimientosByIdCorregir: {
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
                    motivo: string;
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
                        creado_por_id: number | null;
                        /** @enum {string} */
                        estado: "borrador" | "pedido" | "parcial" | "recibido" | "cancelado";
                        fecha_pedido: string | null;
                        fecha_prevista: string | null;
                        fecha_recepcion: string | null;
                        id: number;
                        importe: number;
                        incidencia: string;
                        /** @description Las líneas que ya han llegado enteras */
                        lineas_recibidas?: number;
                        lineas_total?: number;
                        notas: string;
                        proveedor: string;
                        proveedor_id: number;
                        referencia: string;
                        /** @description Lo que se pide, por las dos primeras líneas */
                        resumen?: string;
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
                        creado_por_id: number | null;
                        /** @enum {string} */
                        estado: "borrador" | "pedido" | "parcial" | "recibido" | "cancelado";
                        fecha_pedido: string | null;
                        fecha_prevista: string | null;
                        fecha_recepcion: string | null;
                        id: number;
                        importe: number;
                        incidencia: string;
                        /** @description Las líneas que ya han llegado enteras */
                        lineas_recibidas?: number;
                        lineas_total?: number;
                        notas: string;
                        proveedor: string;
                        proveedor_id: number;
                        referencia: string;
                        /** @description Lo que se pide, por las dos primeras líneas */
                        resumen?: string;
                    } & {
                        lineas: {
                            cantidad: number;
                            control: components["schemas"]["ControlRepuesto"];
                            /** @description De lo recibido, lo devuelto o desechado que no se espera que repongan */
                            devuelta: number;
                            /** @description De lo recibido, lo que falta por revisar */
                            en_revision: number;
                            id: number;
                            precio: number;
                            recibida: number;
                            repuesto: string;
                            repuesto_codigo: string;
                            repuesto_id: number;
                            /**
                             * @description Este artículo se revisa siempre al llegar
                             * @enum {integer}
                             */
                            revisar: 0 | 1;
                            solicitud_id: number | null;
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
    postAlmacenPedidosByIdDevolucion: {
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
                    linea_id: number;
                    lote_id?: number | null;
                    motivo: string;
                    /** @description El pedido vuelve a esperarlo */
                    reponer?: boolean;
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
                        /** @constant */
                        ok: true;
                    };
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
                        /** @description Obligatorio si el repuesto se lleva por lotes o series. Suman la cantidad */
                        lotes?: components["schemas"]["EntradaLote"][];
                        /** @description Hay que mirarlo antes de usarlo. No cuenta en el almacén hasta aceptarlo */
                        revisar?: boolean;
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
                        /** @description Cuántas líneas se han quedado por revisar */
                        por_revisar: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAlmacenRecuentos: {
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
                        almacen: string;
                        almacen_id: number;
                        cerrado: string | null;
                        cerrado_por: string | null;
                        contadas: number;
                        creado: string;
                        creado_por: string | null;
                        diferencias: number;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado";
                        id: number;
                        justificacion: string;
                        nombre: string;
                        total: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenRecuentos: {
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
                    nombre: string;
                };
            };
        };
        responses: {
            /** @description Correcto */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAlmacenRecuentosById: {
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
                        almacen: string;
                        almacen_id: number;
                        cerrado: string | null;
                        cerrado_por: string | null;
                        contadas: number;
                        creado: string;
                        creado_por: string | null;
                        diferencias: number;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado";
                        id: number;
                        justificacion: string;
                        lineas: {
                            anterior: number | null;
                            codigo: string;
                            contada: number | null;
                            contada_en: string | null;
                            contada_por: string | null;
                            descripcion: string;
                            diferencia: number | null;
                            habia: number | null;
                            hueco: string;
                            repuesto_id: number;
                            unidad: string;
                        }[];
                        nombre: string;
                        total: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenRecuentosByIdCerrar: {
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
                    justificacion?: string;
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
                        ajustes: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAlmacenRecuentosByIdRepuestosByRepuesto: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                repuesto: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    contada: number;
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
    getAlmacenRepuestos: {
        parameters: {
            query?: {
                /** @description Solo los que hay que pedir */
                a_pedir?: "1";
                /** @description Solo los de esta máquina */
                activo_id?: number;
                /** @description Solo los de esta clase */
                clase?: "repuesto" | "consumible" | "herramienta" | "instrumento" | "epi";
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
                    /** @enum {string} */
                    clase?: "repuesto" | "consumible" | "herramienta" | "instrumento" | "epi";
                    codigo: string;
                    critico?: boolean;
                    descripcion: string;
                    epi?: string | null;
                    fabricante?: string;
                    familia?: string | null;
                    notas?: string;
                    /** @description Solo al dar de alta */
                    precio?: number;
                    proveedor_id?: number | null;
                    proxima_calibracion?: string | null;
                    punto_pedido?: number | null;
                    referencia_fabricante?: string;
                    referencia_proveedor?: string;
                    /** @description Al llegar de un proveedor, no se puede usar hasta que alguien lo acepta */
                    revisar_al_recibir?: boolean;
                    stock_critico?: number;
                    stock_maximo?: number | null;
                    stock_minimo?: number;
                    talla?: string;
                    unidad?: string;
                    vida_meses?: number | null;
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
                            posicion: string;
                        }[];
                        movimientos: {
                            almacen: string;
                            almacen_id: number;
                            cantidad: number;
                            comentario: string;
                            /** @enum {integer} */
                            corregido: 0 | 1;
                            /** @description El movimiento que este deja sin efecto */
                            corrige_id: number | null;
                            creado: string;
                            id: number;
                            lote: string | null;
                            orden_id: number | null;
                            pedido_id: number | null;
                            precio: number;
                            recuento_id: number | null;
                            repuesto: string;
                            repuesto_codigo: string;
                            repuesto_id: number;
                            /** @enum {string} */
                            tipo: "entrada" | "salida" | "devolucion" | "devolucion_proveedor" | "prestamo" | "ajuste" | "traslado";
                            unidad: string;
                            usuario: string | null;
                            usuario_id: number | null;
                        }[];
                        plazo_entrega_dias: number | null;
                        por_almacen: {
                            almacen: string;
                            almacen_codigo: string;
                            almacen_id: number;
                            /** @enum {string} */
                            almacen_tipo: "propio" | "consigna" | "terceros";
                            cantidad: number;
                            hueco: string;
                        }[];
                        /** @description Consumo diario × plazo del proveedor + stock mínimo */
                        punto_pedido_sugerido: number | null;
                        /** @description z · σ · √plazo, con un nivel de servicio del 95 % */
                        stock_seguridad_sugerido: number | null;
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
                    /** @enum {string} */
                    clase?: "repuesto" | "consumible" | "herramienta" | "instrumento" | "epi";
                    codigo: string;
                    critico?: boolean;
                    descripcion: string;
                    epi?: string | null;
                    fabricante?: string;
                    familia?: string | null;
                    notas?: string;
                    /** @description Solo al dar de alta */
                    precio?: number;
                    proveedor_id?: number | null;
                    proxima_calibracion?: string | null;
                    punto_pedido?: number | null;
                    referencia_fabricante?: string;
                    referencia_proveedor?: string;
                    /** @description Al llegar de un proveedor, no se puede usar hasta que alguien lo acepta */
                    revisar_al_recibir?: boolean;
                    stock_critico?: number;
                    stock_maximo?: number | null;
                    stock_minimo?: number;
                    talla?: string;
                    unidad?: string;
                    vida_meses?: number | null;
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
    putAlmacenRepuestosByIdControl: {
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
                    control: components["schemas"]["ControlRepuesto"];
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
    getAlmacenRepuestosByIdDatosTecnicos: {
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
                        husillo: {
                            carga_dinamica: number | null;
                            carga_estatica: number | null;
                            clase_tolerancia: number | null;
                            diametro_bola: number | null;
                            diametro_nominal: number;
                            longitud_roscada: number | null;
                            paso: number;
                            velocidad_limite: number | null;
                            vueltas_cargadas: number | null;
                        } | null;
                        rodamiento: {
                            ancho: number | null;
                            angulo_contacto: number;
                            carga_dinamica: number | null;
                            carga_estatica: number | null;
                            carga_fatiga: number | null;
                            diametro_elemento: number | null;
                            diametro_exterior: number;
                            diametro_interior: number;
                            diametro_paso: number | null;
                            elementos: number | null;
                            /** @description Frecuencias de defecto, en veces por vuelta del eje. null si falta geometría */
                            frecuencias: {
                                elemento: number;
                                jaula: number;
                                pista_exterior: number;
                                pista_interior: number;
                            } | null;
                            /** @enum {string} */
                            tipo: "rigido_bolas" | "contacto_angular" | "rotula_bolas" | "rodillos_cilindricos" | "rodillos_conicos" | "rotula_rodillos" | "agujas" | "axial";
                            velocidad_limite: number | null;
                        } | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAlmacenRepuestosByIdDatosTecnicos: {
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
                    husillo?: {
                        carga_dinamica?: number | null;
                        carga_estatica?: number | null;
                        clase_tolerancia?: number | null;
                        diametro_bola?: number | null;
                        diametro_nominal: number;
                        longitud_roscada?: number | null;
                        paso: number;
                        velocidad_limite?: number | null;
                        vueltas_cargadas?: number | null;
                    } | null;
                    rodamiento?: {
                        ancho?: number | null;
                        angulo_contacto?: number;
                        carga_dinamica?: number | null;
                        carga_estatica?: number | null;
                        carga_fatiga?: number | null;
                        diametro_elemento?: number | null;
                        diametro_exterior: number;
                        diametro_interior: number;
                        diametro_paso?: number | null;
                        elementos?: number | null;
                        /** @enum {string} */
                        tipo: "rigido_bolas" | "contacto_angular" | "rotula_bolas" | "rodillos_cilindricos" | "rodillos_conicos" | "rotula_rodillos" | "agujas" | "axial";
                        velocidad_limite?: number | null;
                    } | null;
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
    getAlmacenRepuestosByIdEquivalentes: {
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
                    "application/json": components["schemas"]["Equivalente"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAlmacenRepuestosByIdEquivalentes: {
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
                    repuestos: number[];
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
    getAlmacenRepuestosByIdLotes: {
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
                        control: components["schemas"]["ControlRepuesto"];
                        lotes: {
                            caduca: string | null;
                            certificado: string;
                            codigo: string;
                            hay: number;
                            id: number;
                            /** @description Por qué no se puede usar */
                            no_usar: string | null;
                            ordenes: {
                                activo_id: number;
                                cantidad: number;
                                maquina: string;
                                orden_id: number;
                            }[];
                            por_almacen: {
                                almacen: string;
                                almacen_id: number;
                                cantidad: number;
                            }[];
                            retirado: string;
                        }[];
                        /** @description Lo que hay sin lote en cada almacén */
                        sueltas: {
                            almacen: string;
                            almacen_id: number;
                            cantidad: number;
                        }[];
                    };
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
    getAlmacenRepuestosByIdProveedores: {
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
                    "application/json": components["schemas"]["OpcionCompra"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAlmacenRepuestosByIdProveedores: {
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
                    proveedores: {
                        habitual?: boolean;
                        lote?: number;
                        marca?: string;
                        plazo_dias?: number | null;
                        precio?: number | null;
                        proveedor_id: number;
                        referencia_fabricante?: string;
                        referencia_proveedor?: string;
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
    getAlmacenRevisiones: {
        parameters: {
            query?: {
                pedido_id?: number;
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
                        aceptada: number | null;
                        almacen: string;
                        almacen_id: number;
                        cantidad: number;
                        codigo: string;
                        comentario: string;
                        control: components["schemas"]["ControlRepuesto"];
                        creado: string;
                        decidido: string | null;
                        decidido_por: string | null;
                        descripcion: string;
                        /** @enum {string|null} */
                        destino: "reponer" | "devolver" | "desechar" | null;
                        id: number;
                        pedido_id: number;
                        proveedor: string;
                        rechazada: number | null;
                        recibido_por: string | null;
                        repuesto_id: number;
                        unidad: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenRevisionesByIdDecision: {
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
                    aceptada: number;
                    comentario?: string;
                    /**
                     * @description Qué se hace con lo que no vale. Al reponer, el pedido vuelve a esperarlo
                     * @enum {string}
                     */
                    destino?: "reponer" | "devolver" | "desechar";
                    /** @description Obligatorio si el repuesto se lleva por lotes o series. Suman la cantidad */
                    lotes?: components["schemas"]["EntradaLote"][];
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
                        /** @constant */
                        ok: true;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAlmacenSolicitudes: {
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
                        creado: string;
                        creado_por: string | null;
                        creado_por_id: number | null;
                        /** @enum {string} */
                        estado: "pendiente" | "aprobada" | "rechazada" | "cancelada";
                        id: number;
                        /** @description Aproximado. El aprobado, si ya está decidida */
                        importe: number;
                        lineas_total: number;
                        motivo: string;
                        orden_id: number | null;
                        para_cuando: string | null;
                        resumen: string;
                        /**
                         * @description Cómo va, contando lo que ya se ha pedido y lo que ha llegado
                         * @enum {string}
                         */
                        situacion: "pendiente" | "aprobada" | "rechazada" | "cancelada" | "pedida" | "recibida";
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenSolicitudes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    lineas: {
                        cantidad: number;
                        /** @description Si no está en el catálogo */
                        descripcion?: string;
                        /** @description Aproximado. Vacío, el del catálogo */
                        precio?: number | null;
                        repuesto_id?: number | null;
                    }[];
                    motivo: string;
                    orden_id?: number | null;
                    para_cuando?: string | null;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAlmacenSolicitudesById: {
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
                        creado_por_id: number | null;
                        /** @enum {string} */
                        estado: "pendiente" | "aprobada" | "rechazada" | "cancelada";
                        id: number;
                        /** @description Aproximado. El aprobado, si ya está decidida */
                        importe: number;
                        lineas: {
                            aprobada: number | null;
                            cantidad: number;
                            codigo: string | null;
                            descripcion: string;
                            id: number;
                            pedida: number;
                            por_pedir: number;
                            precio: number;
                            proveedor_id: number | null;
                            recibida: number;
                            repuesto_id: number | null;
                            unidad: string;
                        }[];
                        lineas_total: number;
                        motivo: string;
                        orden_id: number | null;
                        para_cuando: string | null;
                        pasos: {
                            comentario: string;
                            creado: string;
                            importe: number;
                            /** @enum {string} */
                            paso: "enviada" | "corregida" | "aprobada" | "rechazada" | "cancelada";
                            usuario: string | null;
                        }[];
                        pedidos: {
                            /** @enum {string} */
                            estado: "borrador" | "pedido" | "parcial" | "recibido" | "cancelado";
                            id: number;
                            proveedor: string;
                        }[];
                        puede_cancelar: boolean;
                        puede_corregir: boolean;
                        puede_decidir: boolean;
                        resumen: string;
                        /**
                         * @description Cómo va, contando lo que ya se ha pedido y lo que ha llegado
                         * @enum {string}
                         */
                        situacion: "pendiente" | "aprobada" | "rechazada" | "cancelada" | "pedida" | "recibida";
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAlmacenSolicitudesById: {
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
                    lineas: {
                        cantidad: number;
                        /** @description Si no está en el catálogo */
                        descripcion?: string;
                        /** @description Aproximado. Vacío, el del catálogo */
                        precio?: number | null;
                        repuesto_id?: number | null;
                    }[];
                    motivo: string;
                    orden_id?: number | null;
                    para_cuando?: string | null;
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
                        /** @constant */
                        ok: true;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenSolicitudesByIdCancelar: {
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
                        /** @constant */
                        ok: true;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenSolicitudesByIdDecision: {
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
                    /** @enum {string} */
                    decision: "aprobar" | "rechazar";
                    lineas?: {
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
                        /** @constant */
                        ok: true;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenSolicitudesByIdPedir: {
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
                    lineas: {
                        cantidad: number;
                        linea_id: number;
                        proveedor_id: number;
                        /** @description Qué artículo es, si se pidió algo que no estaba en el catálogo */
                        repuesto_id?: number | null;
                    }[];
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
                        pedidos: {
                            id: number;
                            proveedor: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAlmacenTraslados: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    a_id: number;
                    cantidad: number;
                    comentario?: string;
                    de_id: number;
                    lote_id?: number | null;
                    repuesto_id: number;
                };
            };
        };
        responses: {
            /** @description Correcto */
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
    getAmfes: {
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
                        activo: string | null;
                        activo_codigo: string | null;
                        activo_id: number | null;
                        clase: string | null;
                        /** @enum {string} */
                        estado: "borrador" | "aprobado" | "con_cambios" | "retirado";
                        fallos: number;
                        id: number;
                        peor: number | null;
                        por_decidir: number;
                        responsable: string | null;
                        revisar: string | null;
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAmfes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    alcance?: string;
                    clase_id?: number | null;
                    responsable_id?: number | null;
                    revisar?: string | null;
                    titulo: string;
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
    getAmfesById: {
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
                        activo: string | null;
                        activo_codigo: string | null;
                        activo_id: number | null;
                        alcance: string;
                        aprobado: string | null;
                        aprobado_por: string | null;
                        clase: string | null;
                        clase_id: number | null;
                        escala: {
                            deteccion: {
                                texto: string;
                                valor: number;
                            }[];
                            frecuencia: {
                                texto: string;
                                valor: number;
                            }[];
                            gravedad: {
                                texto: string;
                                valor: number;
                            }[];
                            limite_gravedad: number;
                            limite_npr: number;
                        };
                        /** @enum {string} */
                        estado: "borrador" | "aprobado" | "con_cambios" | "retirado";
                        falta: string[];
                        filas: {
                            acciones: components["schemas"]["Accion"][];
                            aceptado: string;
                            averias: number | null;
                            causa: string;
                            control: string;
                            deteccion: number;
                            efecto: string;
                            elemento: string | null;
                            elemento_id: number | null;
                            fallo: string;
                            frecuencia: number;
                            funcion: string;
                            gravedad: number;
                            id: number;
                            npr: number;
                            /** @enum {string} */
                            situacion: "bien" | "sin_decidir" | "con_accion" | "por_revalorar" | "aceptada";
                            valorada: string;
                            veces: {
                                creado: string;
                                deteccion: number;
                                frecuencia: number;
                                gravedad: number;
                                motivo: string;
                                npr: number;
                                usuario: string | null;
                            }[];
                        }[];
                        id: number;
                        puede_cambiar: boolean;
                        puede_planificar: boolean;
                        responsable: string | null;
                        responsable_id: number | null;
                        revisar: string | null;
                        titulo: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAmfesById: {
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
                    activo_id?: number | null;
                    alcance?: string;
                    clase_id?: number | null;
                    responsable_id?: number | null;
                    revisar?: string | null;
                    titulo: string;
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
    postAmfesByIdEstado: {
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
                    accion: "aprobar" | "retirar" | "recuperar";
                    revisar?: string | null;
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
    postAmfesByIdFilas: {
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
                    causa?: string;
                    control?: string;
                    deteccion: number;
                    efecto: string;
                    elemento_id?: number | null;
                    fallo: string;
                    frecuencia: number;
                    funcion: string;
                    gravedad: number;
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
    putAmfesByIdFilasByFila: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                fila: number;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    causa?: string;
                    control?: string;
                    efecto: string;
                    elemento_id?: number | null;
                    fallo: string;
                    funcion: string;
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
    postAmfesByIdFilasByFilaDecidir: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                fila: number;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    deteccion?: number;
                    frecuencia?: number;
                    gravedad?: number;
                    motivo: string;
                    /** @enum {string} */
                    que: "puntuar" | "aceptar" | "quitar";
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
    getAmfesEscala: {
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
                        escala: {
                            deteccion: {
                                texto: string;
                                valor: number;
                            }[];
                            frecuencia: {
                                texto: string;
                                valor: number;
                            }[];
                            gravedad: {
                                texto: string;
                                valor: number;
                            }[];
                            limite_gravedad: number;
                            limite_npr: number;
                        };
                        numero: number;
                        puede: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAmfesEscala: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    deteccion: {
                        texto: string;
                        valor: number;
                    }[];
                    frecuencia: {
                        texto: string;
                        valor: number;
                    }[];
                    gravedad: {
                        texto: string;
                        valor: number;
                    }[];
                    limite_gravedad: number;
                    limite_npr: number;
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
    getAnalisis: {
        parameters: {
            query?: {
                estado?: "abierto" | "cerrado";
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
                        acciones: number;
                        acciones_abiertas: number;
                        activo_codigo: string | null;
                        activo_id: number | null;
                        activo_nombre: string | null;
                        causa_raiz: string;
                        cerrado: string | null;
                        creado: string;
                        elemento: string | null;
                        elemento_id: number | null;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado";
                        id: number;
                        /** @enum {string} */
                        metodo: "5porques" | "ishikawa";
                        problema: string;
                        responsable: string | null;
                        responsable_id: number | null;
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAnalisis: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    causa_raiz?: string;
                    elemento_id?: number | null;
                    /** @description Causas por cada una de las 6 M */
                    ishikawa?: {
                        mano_obra?: string[];
                        maquina?: string[];
                        material?: string[];
                        medicion?: string[];
                        medio_ambiente?: string[];
                        metodo?: string[];
                    };
                    /** @enum {string} */
                    metodo?: "5porques" | "ishikawa";
                    /** @description Averías que estudia */
                    ordenes?: number[];
                    /** @description De 1 a 7 «¿por qué?» encadenados */
                    porques?: string[];
                    problema?: string;
                    responsable_id?: number | null;
                    titulo: string;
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
    getAnalisisById: {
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
                        acciones: number;
                        acciones_abiertas: number;
                        activo_codigo: string | null;
                        activo_id: number | null;
                        activo_nombre: string | null;
                        causa_raiz: string;
                        cerrado: string | null;
                        creado: string;
                        elemento: string | null;
                        elemento_id: number | null;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado";
                        id: number;
                        ishikawa: {
                            mano_obra: string[];
                            maquina: string[];
                            material: string[];
                            medicion: string[];
                            medio_ambiente: string[];
                            metodo: string[];
                        };
                        lista_acciones: components["schemas"]["Accion"][];
                        /** @enum {string} */
                        metodo: "5porques" | "ishikawa";
                        ordenes: {
                            creada: string;
                            estado: string;
                            horas_parada: number | null;
                            id: number;
                            titulo: string;
                        }[];
                        porques: string[];
                        problema: string;
                        responsable: string | null;
                        responsable_id: number | null;
                        titulo: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAnalisisById: {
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
                    activo_id?: number | null;
                    causa_raiz?: string;
                    elemento_id?: number | null;
                    /** @enum {string} */
                    estado?: "abierto" | "cerrado";
                    /** @description Causas por cada una de las 6 M */
                    ishikawa?: {
                        mano_obra?: string[];
                        maquina?: string[];
                        material?: string[];
                        medicion?: string[];
                        medio_ambiente?: string[];
                        metodo?: string[];
                    };
                    /** @enum {string} */
                    metodo?: "5porques" | "ishikawa";
                    /** @description Averías que estudia */
                    ordenes?: number[];
                    /** @description De 1 a 7 «¿por qué?» encadenados */
                    porques?: string[];
                    problema?: string;
                    responsable_id?: number | null;
                    titulo: string;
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
    getAnalisisCandidatos: {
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
                        activo_codigo: string;
                        activo_id: number;
                        activo_nombre: string;
                        averias: number;
                        elemento: string;
                        elemento_id: number;
                        ordenes: number[];
                        ultima: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAsignables: {
        parameters: {
            query?: {
                /** @description Para saber quién está habilitado para esta máquina */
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
                    "application/json": {
                        especialidad: components["schemas"]["Especialidad"];
                        horas_pendientes: number;
                        horas_semana: number;
                        id: number;
                        /** @description Con activo_id: las habilitaciones que le faltan para esa máquina */
                        le_falta: string[];
                        /** @description La ausencia de ahora o la siguiente */
                        no_esta: {
                            desde: string;
                            hasta: string;
                        } | null;
                        nombre: string;
                        ordenes_abiertas: number;
                        rol: components["schemas"]["Rol"];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getAuditoriasCalidad: {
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
                        auditor: string | null;
                        auditor_id: number | null;
                        entidad: string;
                        /** @enum {string} */
                        estado: "planificada" | "en_curso" | "informe" | "seguimiento" | "cerrada" | "cancelada";
                        fecha: string;
                        hasta: string | null;
                        id: number;
                        no_conformidades: number;
                        otros: number;
                        pendientes: number;
                        proveedor: string | null;
                        proveedor_id: number | null;
                        puntos: number;
                        repite_meses: number | null;
                        responsable: string | null;
                        responsable_id: number | null;
                        /** @enum {string} */
                        riesgo: "bajo" | "medio" | "alto";
                        /** @enum {string} */
                        tipo: "interna" | "proveedor" | "externa";
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAuditoriasCalidad: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    agenda?: string;
                    alcance: string;
                    auditor_id?: number | null;
                    criterios: string;
                    entidad?: string;
                    equipo?: number[];
                    fecha: string;
                    habilitacion?: string | null;
                    hasta?: string | null;
                    informe_externo?: string;
                    lista_id?: number | null;
                    objetivo?: string;
                    proveedor_id?: number | null;
                    repite_meses?: number | null;
                    responsable_id?: number | null;
                    /** @enum {string} */
                    riesgo?: "bajo" | "medio" | "alto";
                    /** @enum {string} */
                    tipo: "interna" | "proveedor" | "externa";
                    titulo: string;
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
    getAuditoriasCalidadById: {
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
                        agenda: string;
                        alcance: string;
                        anterior_id: number | null;
                        aprobada: string | null;
                        aprobada_por: string | null;
                        auditor: string | null;
                        auditor_id: number | null;
                        cambios: {
                            creado: string;
                            detalle: string;
                            /** @enum {string} */
                            que: "creada" | "cambiada" | "empezada" | "informe" | "devuelta" | "aprobada" | "cerrada" | "cancelada";
                            usuario: string | null;
                        }[];
                        cerrada: string | null;
                        conclusiones: string;
                        conflicto_motivo: string;
                        conflictos: string[];
                        criterios: string;
                        entidad: string;
                        equipo: {
                            id: number;
                            nombre: string;
                        }[];
                        es_auditor: boolean;
                        /** @enum {string} */
                        estado: "planificada" | "en_curso" | "informe" | "seguimiento" | "cerrada" | "cancelada";
                        falta: string[];
                        fecha: string;
                        habilitacion: string | null;
                        habilitacion_nombre: string | null;
                        hasta: string | null;
                        id: number;
                        informe_externo: string;
                        lista: string | null;
                        lista_id: number | null;
                        lista_version: number | null;
                        objetivo: string;
                        proveedor: string | null;
                        proveedor_id: number | null;
                        puede_aprobar: boolean;
                        puede_auditar: boolean;
                        puede_planificar: boolean;
                        puntos: {
                            accion_eficacia: string | null;
                            accion_estado: string | null;
                            accion_id: number | null;
                            contestado: string | null;
                            documento: string | null;
                            documento_id: number | null;
                            evidencia: string;
                            id: number;
                            no_conformidad_estado: string | null;
                            no_conformidad_id: number | null;
                            pendiente: boolean;
                            pregunta: string;
                            requisito: string;
                            reservado: string;
                            /** @enum {string|null} */
                            resultado: "conforme" | "no_conformidad" | "observacion" | "mejora" | "no_aplica" | null;
                            usuario: string | null;
                        }[];
                        repite_meses: number | null;
                        responsable: string | null;
                        responsable_id: number | null;
                        /** @enum {string} */
                        riesgo: "bajo" | "medio" | "alto";
                        /** @enum {string} */
                        tipo: "interna" | "proveedor" | "externa";
                        titulo: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAuditoriasCalidadById: {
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
                    agenda?: string;
                    alcance: string;
                    auditor_id?: number | null;
                    criterios: string;
                    entidad?: string;
                    equipo?: number[];
                    fecha: string;
                    habilitacion?: string | null;
                    hasta?: string | null;
                    informe_externo?: string;
                    lista_id?: number | null;
                    objetivo?: string;
                    proveedor_id?: number | null;
                    repite_meses?: number | null;
                    responsable_id?: number | null;
                    /** @enum {string} */
                    riesgo?: "bajo" | "medio" | "alto";
                    /** @enum {string} */
                    tipo: "interna" | "proveedor" | "externa";
                    titulo: string;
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
    postAuditoriasCalidadByIdEstado: {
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
                    estado: "en_curso" | "informe" | "seguimiento" | "cerrada" | "cancelada";
                    texto?: string;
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
    postAuditoriasCalidadByIdPuntos: {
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
                    pregunta: string;
                    requisito?: string;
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
    putAuditoriasCalidadByIdPuntosByPunto: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                punto: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    evidencia?: string;
                    reservado?: string;
                    /** @enum {string|null} */
                    resultado: "conforme" | "no_conformidad" | "observacion" | "mejora" | "no_aplica" | null;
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
    postAuditoriasCalidadByIdPuntosByPuntoDerivar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                punto: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    fecha?: string | null;
                    responsable_id?: number | null;
                    titulo: string;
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
    getAuditoriasCalidadListas: {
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
                        id: number;
                        nombre: string;
                        preguntas: {
                            documento_id: number | null;
                            pregunta: string;
                            requisito: string;
                        }[];
                        retirada: boolean;
                        version: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAuditoriasCalidadListas: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    nombre: string;
                    preguntas: {
                        documento_id?: number | null;
                        pregunta: string;
                        requisito?: string;
                    }[];
                    retirada?: boolean;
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
    putAuditoriasCalidadListasById: {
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
                    nombre: string;
                    preguntas: {
                        documento_id?: number | null;
                        pregunta: string;
                        requisito?: string;
                    }[];
                    retirada?: boolean;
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
    getAusencias: {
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
                        /** Format: date */
                        desde: string;
                        /** Format: date */
                        hasta: string;
                        id: number;
                        ordenes_abiertas: number;
                        persona: string;
                        suplente: string | null;
                        suplente_id: number | null;
                        usuario_id: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAusencias: {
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
                    desde: string;
                    /** Format: date */
                    hasta: string;
                    suplente_id?: number | null;
                    usuario_id: number;
                };
            };
        };
        responses: {
            /** @description Correcto */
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
    deleteAusenciasById: {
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
    getAutoevaluaciones: {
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
                        cerrada: string | null;
                        criterios: number;
                        /** @enum {string} */
                        estado: "abierta" | "consenso" | "cerrada";
                        fecha_limite: string | null;
                        hechos: number;
                        id: number;
                        maximo: number;
                        modelo: string;
                        puntos: number | null;
                        responsable: string | null;
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAutoevaluaciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    alcance?: string;
                    fecha_limite?: string | null;
                    modelo_id?: number | null;
                    responsable_id?: number | null;
                    titulo: string;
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
    getAutoevaluacionesById: {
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
                        acciones: components["schemas"]["Accion"][];
                        alcance: string;
                        antes: {
                            id: number;
                            maximo: number;
                            puntos: number | null;
                            titulo: string;
                        } | null;
                        cerrada: string | null;
                        cerrada_por: string | null;
                        criterios: {
                            acordada: {
                                evidencias: string;
                                fuertes: string;
                                mejorar: string;
                                nota: number;
                                puntos: number[];
                                usuario: string | null;
                            } | null;
                            antes: number | null;
                            codigo: string;
                            guia: string;
                            mia: {
                                evidencias: string;
                                fuertes: string;
                                mejorar: string;
                                nota: number;
                                puntos: number[];
                                usuario: string | null;
                            } | null;
                            nombre: string;
                            notas: {
                                evidencias: string;
                                fuertes: string;
                                mejorar: string;
                                nota: number;
                                puntos: number[];
                                usuario: string | null;
                            }[];
                            personas: number;
                            peso: number;
                            preguntas: string[];
                            /** @enum {string} */
                            tipo: "como" | "resultados";
                        }[];
                        /** @enum {string} */
                        estado: "abierta" | "consenso" | "cerrada";
                        falta: string[];
                        fecha_limite: string | null;
                        id: number;
                        maximo: number;
                        modelo: string;
                        modelo_id: number | null;
                        puede_planificar: boolean;
                        puntos: number | null;
                        responsable: string | null;
                        responsable_id: number | null;
                        titulo: string;
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putAutoevaluacionesById: {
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
                    alcance?: string;
                    fecha_limite?: string | null;
                    responsable_id?: number | null;
                    titulo: string;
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
    postAutoevaluacionesByIdEstado: {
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
                    accion: "juntar" | "cerrar" | "volver" | "descartar";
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
    putAutoevaluacionesByIdNotas: {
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
                    consenso: boolean;
                    criterio: string;
                    evidencias?: string;
                    fuertes?: string;
                    mejorar?: string;
                    puntos: number[];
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
    getAutoevaluacionesModelos: {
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
                        modelos: {
                            como: string[];
                            criterios: {
                                codigo: string;
                                guia: string;
                                nombre: string;
                                peso: number;
                                /** @enum {string} */
                                tipo: "como" | "resultados";
                            }[];
                            id: number | null;
                            nombre: string;
                            numero: number;
                            resultados: string[];
                        }[];
                        puede: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAutoevaluacionesModelos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    como: string[];
                    criterios: {
                        codigo: string;
                        guia: string;
                        nombre: string;
                        peso: number;
                        /** @enum {string} */
                        tipo: "como" | "resultados";
                    }[];
                    nombre: string;
                    resultados: string[];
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
    getAutoevaluacionesReconocimientos: {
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
                        alcance: string;
                        documento: string | null;
                        documento_id: number | null;
                        entidad: string;
                        fecha: string;
                        id: number;
                        resultado: string;
                        /** @enum {string} */
                        tipo: "evaluacion" | "reconocimiento";
                        titulo: string;
                        valido_hasta: string | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postAutoevaluacionesReconocimientos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    alcance?: string;
                    documento_id?: number | null;
                    entidad: string;
                    fecha: string;
                    resultado?: string;
                    /** @enum {string} */
                    tipo: "evaluacion" | "reconocimiento";
                    titulo: string;
                    valido_hasta?: string | null;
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
    putAutoevaluacionesReconocimientosById: {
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
                    alcance?: string;
                    documento_id?: number | null;
                    entidad: string;
                    fecha: string;
                    resultado?: string;
                    /** @enum {string} */
                    tipo: "evaluacion" | "reconocimiento";
                    titulo: string;
                    valido_hasta?: string | null;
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
    deleteAutoevaluacionesReconocimientosById: {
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
                            /** @description Horas de uso desde la avería anterior de la máquina; si se filtra por elemento, desde la avería anterior de ese elemento en la misma máquina */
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
    getBusqueda: {
        parameters: {
            query?: {
                /** @description Lo que se busca (dos letras o una cifra como mínimo; con menos no hay resultados) */
                q?: string;
                /** @description Buscar solo en un tipo; salen más de cada uno */
                tipo?: components["schemas"]["TipoResultado"];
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
                        /** @description Un grupo por tipo con resultados; primero, el que tiene justo ese código. */
                        grupos: {
                            hay_mas: boolean;
                            resultados: components["schemas"]["ResultadoBusqueda"][];
                            tipo: components["schemas"]["TipoResultado"];
                        }[];
                        /** @description Los tipos en los que puede buscar esta persona. */
                        tipos: components["schemas"]["TipoResultado"][];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getBusquedaRecomendaciones: {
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
                        /** @enum {string} */
                        clave: "mis_ordenes" | "urgentes" | "paradas";
                        resultados: components["schemas"]["ResultadoBusqueda"][];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getCalendario: {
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
                        cambiado: string | null;
                        cambiado_por: string | null;
                        /** @description Días que no siguen la semana. Sin tramos, cerrado */
                        dias: {
                            /** Format: date */
                            desde: string;
                            /** Format: date */
                            hasta: string;
                            nombre: string;
                            tramos: components["schemas"]["TramoHorario"][];
                        }[];
                        heredado_de: string | null;
                        motivo: string;
                        puede_cambiar: boolean;
                        /** @description De lunes a domingo, los tramos de cada día */
                        semana: components["schemas"]["TramoHorario"][][];
                        /** @description 0 si nadie lo ha puesto */
                        version: number;
                        /** @enum {string} */
                        zona: "Europe/Madrid" | "Atlantic/Canary";
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putCalendario: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Días que no siguen la semana. Sin tramos, cerrado */
                    dias: {
                        /** Format: date */
                        desde: string;
                        /** Format: date */
                        hasta: string;
                        nombre: string;
                        tramos: components["schemas"]["TramoHorario"][];
                    }[];
                    motivo: string;
                    /** @description De lunes a domingo, los tramos de cada día */
                    semana: components["schemas"]["TramoHorario"][][];
                    version: number;
                    /** @enum {string} */
                    zona: "Europe/Madrid" | "Atlantic/Canary";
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
    getCalidad: {
        parameters: {
            query?: {
                meses?: number;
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
                        desde: string;
                        hoy: string;
                        meses: number;
                        no_conformidades: number;
                        pareto: {
                            gravedad: {
                                acumulado: number;
                                clave: string;
                                porcentaje: number;
                                valor: number;
                            }[];
                            maquina: {
                                acumulado: number;
                                clave: string;
                                porcentaje: number;
                                valor: number;
                            }[];
                            origen: {
                                acumulado: number;
                                clave: string;
                                porcentaje: number;
                                valor: number;
                            }[];
                            proveedor: {
                                acumulado: number;
                                clave: string;
                                porcentaje: number;
                                valor: number;
                            }[];
                        };
                        pendientes: {
                            de: {
                                id: number;
                                /** @enum {string} */
                                tipo: "no_conformidad" | "proyecto" | "analisis" | "amfe" | "autoevaluacion" | "riesgo" | "revision";
                            } | null;
                            fecha: string | null;
                            grave: boolean;
                            id: number;
                            prisa: boolean;
                            que: string;
                            responsable: string | null;
                            responsable_id: number | null;
                            /** @enum {string} */
                            tipo: "no_conformidad" | "accion" | "proyecto" | "auditoria" | "control" | "aparato" | "proveedor" | "amfe" | "autoevaluacion" | "riesgo" | "requisito" | "certificado" | "objetivo" | "revision";
                            titulo: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getCoberturas: {
        parameters: {
            query?: {
                activo_id?: number;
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
                    "application/json": components["schemas"]["Cobertura"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postCoberturas: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CoberturaEntrada"] & {
                    borrador?: boolean;
                    /** @enum {string} */
                    clase: "contrato" | "garantia";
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
    getCoberturasById: {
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
                    "application/json": components["schemas"]["Cobertura"] & {
                        activos: {
                            codigo: string;
                            horas_uso: number;
                            id: number;
                            nombre: string;
                        }[];
                        cambios: {
                            creado: string;
                            detalle: string;
                            motivo: string;
                            /** @enum {string} */
                            que: "creada" | "cambiada" | "borrador" | "vigente" | "suspendida" | "terminada";
                            usuario: string | null;
                        }[];
                        ordenes: {
                            activo_codigo: string;
                            /** @enum {string|null} */
                            alcance: "total" | "parcial" | "no" | null;
                            creada: string;
                            estado: string;
                            id: number;
                            motivo: string;
                            titulo: string;
                        }[];
                        puede_cambiar: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putCoberturasById: {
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
                "application/json": components["schemas"]["CoberturaEntrada"] & {
                    motivo?: string;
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
    postCoberturasByIdEstado: {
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
                    estado: "borrador" | "vigente" | "suspendida" | "terminada";
                    motivo?: string;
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
    getCompetencias: {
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
                        competencias: {
                            activa: boolean;
                            criterios: string;
                            critica: boolean;
                            familia: string;
                            fuente: string;
                            id: number;
                            nombre: string;
                        }[];
                        formaciones: {
                            competencias: number[];
                            desde: string;
                            entidad: string;
                            hasta: string;
                            horas: number | null;
                            id: number;
                            /** @enum {string} */
                            modalidad: "presencial" | "en_linea" | "puesto";
                            nombre: string;
                            personas: {
                                nombre: string;
                                /** @enum {string} */
                                resultado: "apuntada" | "superada" | "no_superada" | "no_fue";
                                usuario_id: number;
                            }[];
                        }[];
                        niveles: {
                            competencia_id: number;
                            fecha: string;
                            id: number;
                            nivel: number | null;
                            revisar: string | null;
                            usuario_id: number;
                        }[];
                        ordenes: {
                            falta: string[];
                            id: number;
                            persona: string;
                            titulo: string;
                        }[];
                        perfiles: {
                            clasificacion: string;
                            id: number;
                            nombre: string;
                            personas: number[];
                        }[];
                        personas: {
                            id: number;
                            nombre: string;
                        }[];
                        propias: {
                            competencia_id: number;
                            nivel: number;
                            usuario_id: number;
                        }[];
                        requisitos: {
                            activo_id: number | null;
                            clase_id: number | null;
                            competencia_id: number;
                            donde: string;
                            id: number;
                            nivel: number;
                            obligatorio: boolean;
                            perfil_id: number | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postCompetencias: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activa?: boolean;
                    criterios?: string;
                    critica?: boolean;
                    familia?: string;
                    fuente?: string;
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
                    "application/json": {
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putCompetenciasById: {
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
                    activa?: boolean;
                    criterios?: string;
                    critica?: boolean;
                    familia?: string;
                    fuente?: string;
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
    postCompetenciasEvaluaciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    competencia_id: number;
                    fecha: string;
                    /** @enum {string} */
                    metodo: "observacion" | "prueba" | "experiencia" | "formacion" | "propia";
                    nivel: number;
                    nota?: string;
                    revisar?: string | null;
                    usuario_id: number;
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
    postCompetenciasEvaluacionesRetirarById: {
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
                    motivo: string;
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
    postCompetenciasFormaciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    competencias?: number[];
                    desde: string;
                    entidad?: string;
                    hasta?: string | null;
                    horas?: number | null;
                    /** @enum {string} */
                    modalidad: "presencial" | "en_linea" | "puesto";
                    nombre: string;
                    personas: {
                        /** @enum {string} */
                        resultado?: "apuntada" | "superada" | "no_superada" | "no_fue";
                        usuario_id: number;
                    }[];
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putCompetenciasFormacionesById: {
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
                    competencias?: number[];
                    desde: string;
                    entidad?: string;
                    hasta?: string | null;
                    horas?: number | null;
                    /** @enum {string} */
                    modalidad: "presencial" | "en_linea" | "puesto";
                    nombre: string;
                    personas: {
                        /** @enum {string} */
                        resultado?: "apuntada" | "superada" | "no_superada" | "no_fue";
                        usuario_id: number;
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
    deleteCompetenciasFormacionesById: {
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
    getCompetenciasMias: {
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
                        competencias: {
                            criterios: string;
                            familia: string;
                            id: number;
                            nivel: number | null;
                            nombre: string;
                            pide: number | null;
                            propia: number | null;
                        }[];
                        formaciones: {
                            desde: string;
                            entidad: string;
                            hasta: string;
                            horas: number | null;
                            id: number;
                            /** @enum {string} */
                            modalidad: "presencial" | "en_linea" | "puesto";
                            nombre: string;
                            /** @enum {string} */
                            resultado: "apuntada" | "superada" | "no_superada" | "no_fue";
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putCompetenciasMiasById: {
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
                    nivel: number;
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
    postCompetenciasPerfiles: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    clasificacion?: string;
                    nombre: string;
                    personas: number[];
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putCompetenciasPerfilesById: {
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
                    clasificacion?: string;
                    nombre: string;
                    personas: number[];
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
    deleteCompetenciasPerfilesById: {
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
    getCompetenciasPersonasById: {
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
                        competencia_id: number;
                        evaluador: string | null;
                        fecha: string;
                        id: number;
                        /** @enum {string} */
                        metodo: "observacion" | "prueba" | "experiencia" | "formacion" | "propia";
                        nivel: number;
                        nota: string;
                        retirada: string | null;
                        retirada_motivo: string;
                        revisar: string | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postCompetenciasRequisitos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    clase_id?: number | null;
                    competencia_id: number;
                    nivel: number;
                    obligatorio?: boolean;
                    perfil_id?: number | null;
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
    deleteCompetenciasRequisitosById: {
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
    getComponentes: {
        parameters: {
            query: {
                activo_id: number;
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
                        activo_id: number;
                        desmontado: string | null;
                        elemento: string | null;
                        elemento_id: number | null;
                        /** @description Las que lleva o duró la pieza */
                        horas: number;
                        horas_desmontaje: number | null;
                        horas_montaje: number;
                        horas_previas: number;
                        id: number;
                        montado: string;
                        /** @enum {string|null} */
                        motivo: "fallo" | "preventivo" | "otro" | null;
                        nombre: string;
                        notas: string;
                        numero_serie: string;
                        orden_desmontaje_id: number | null;
                        orden_montaje_id: number | null;
                        repuesto_codigo: string | null;
                        repuesto_id: number | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postComponentes: {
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
                    elemento_id?: number | null;
                    /** @description Lo que marcaba el contador. Si no llega, se calcula con el uso apuntado */
                    horas_montaje?: number | null;
                    /** @description Las que ya traía la pieza, si no era nueva */
                    horas_previas?: number;
                    /** Format: date */
                    montado: string;
                    nombre: string;
                    notas?: string;
                    /** @description Solo en el GMAO del taller; nunca se envía a la base global */
                    numero_serie?: string;
                    repuesto_id?: number | null;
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
    putComponentesById: {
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
                    elemento_id?: number | null;
                    /** @description Lo que marcaba el contador. Si no llega, se calcula con el uso apuntado */
                    horas_montaje?: number | null;
                    /** @description Las que ya traía la pieza, si no era nueva */
                    horas_previas?: number;
                    /** Format: date */
                    montado: string;
                    nombre: string;
                    notas?: string;
                    /** @description Solo en el GMAO del taller; nunca se envía a la base global */
                    numero_serie?: string;
                    repuesto_id?: number | null;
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
    deleteComponentesById: {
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
    postComponentesByIdDesmontar: {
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
                    desmontado: string;
                    horas_desmontaje?: number | null;
                    /** @enum {string} */
                    motivo: "fallo" | "preventivo" | "otro";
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
    getConsola: {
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
                        organizacion: string | null;
                        partes: {
                            acciones: {
                                clave: string;
                                nombre: string;
                                ruta: string;
                            }[];
                            /** @enum {string} */
                            clave: "organizaciones" | "identidades" | "roles" | "integraciones" | "configuracion" | "auditoria" | "copias" | "soporte" | "derechos";
                            descripcion: string;
                            nombre: string;
                            resumen: string;
                            ruta: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getContinuidad: {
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
                        restauraciones: {
                            copia: string;
                            creado: string;
                            horas_copia: number | null;
                            id: number;
                            /** @enum {string} */
                            resultado: "bien" | "mal";
                            segundos: number | null;
                        }[];
                        servicios: {
                            activo: boolean;
                            cambiado: string;
                            comunicaciones: string;
                            /** @enum {string} */
                            criticidad: "alta" | "media" | "baja";
                            id: number;
                            nombre: string;
                            prioridad: number;
                            procedimiento: string;
                            responsable: string;
                            responsable_id: number;
                            rpo_horas: number;
                            rto_horas: number;
                            ultima_simulacion: string | null;
                            /** @enum {string|null} */
                            ultimo_resultado: "cumple" | "no_cumple" | null;
                        }[];
                        simulaciones: {
                            conclusiones: string;
                            copia_registro_id: number | null;
                            datos_utilizables: boolean;
                            duracion_horas: number;
                            fin: string;
                            id: number;
                            incumple: string[];
                            inicio: string;
                            pasos: {
                                hora: string;
                                nota: string;
                                paso: string;
                                /** @enum {string} */
                                resultado: "bien" | "mal" | "omitido";
                            }[];
                            perdida_horas: number;
                            registrada: string;
                            registrada_por: string | null;
                            /** @enum {string} */
                            resultado: "cumple" | "no_cumple";
                            rpo_horas: number;
                            rto_horas: number;
                            servicio: string;
                            servicio_id: number;
                            /** @enum {string} */
                            tipo: "simulacro" | "ensayo_restauracion";
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postContinuidadServicios: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description A quién se avisa y cómo */
                    comunicaciones?: string;
                    /** @enum {string} */
                    criticidad: "alta" | "media" | "baja";
                    nombre: string;
                    prioridad: number;
                    procedimiento?: string;
                    responsable_id: number;
                    /** @description Punto de recuperación: lo más que se puede perder, en horas de datos */
                    rpo_horas: number;
                    /** @description Tiempo de recuperación: lo más que se puede tardar, en horas */
                    rto_horas: number;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postContinuidadServiciosById: {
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
                    /** @description A quién se avisa y cómo */
                    comunicaciones?: string;
                    /** @enum {string} */
                    criticidad: "alta" | "media" | "baja";
                    nombre: string;
                    prioridad: number;
                    procedimiento?: string;
                    responsable_id: number;
                    /** @description Punto de recuperación: lo más que se puede perder, en horas de datos */
                    rpo_horas: number;
                    /** @description Tiempo de recuperación: lo más que se puede tardar, en horas */
                    rto_horas: number;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postContinuidadSimulaciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    conclusiones?: string;
                    copia_registro_id?: number;
                    datos_utilizables?: boolean;
                    fin?: string;
                    /** @description AAAA-MM-DD HH:MM, UTC */
                    inicio?: string;
                    pasos?: {
                        hora: string;
                        nota?: string;
                        paso: string;
                        /** @enum {string} */
                        resultado: "bien" | "mal" | "omitido";
                    }[];
                    perdida_horas?: number;
                    servicio_id: number;
                    /** @enum {string} */
                    tipo: "simulacro" | "ensayo_restauracion";
                };
            };
        };
        responses: {
            /** @description Registrada */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        duracion_horas: number;
                        id: number;
                        incumple: string[];
                        /** @enum {string} */
                        resultado: "cumple" | "no_cumple";
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getControles: {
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
                        aceptada: number | null;
                        activo: string | null;
                        cantidad: number;
                        creado: string;
                        /** @enum {string|null} */
                        decision: "aceptado" | "parcial" | "concesion" | "rechazado" | null;
                        /** @enum {string} */
                        estado: "abierto" | "por_decidir" | "decidido" | "anulado";
                        id: number;
                        inspector: string | null;
                        no_conformidad_id: number | null;
                        orden_id: number | null;
                        pedido_id: number | null;
                        plan: string;
                        plan_id: number;
                        repuesto: string | null;
                        /** @enum {string|null} */
                        resultado: "conforme" | "no_conforme" | "indeterminado" | null;
                        revision_id: number | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postControles: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    cantidad?: number | null;
                    lote?: string;
                    motivo?: string;
                    orden_id?: number | null;
                    plan_id: number;
                    revision_id?: number | null;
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
    getControlesById: {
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
                        aceptada: number | null;
                        activo: string | null;
                        admite: number;
                        cantidad: number;
                        caracteristicas: {
                            buenas: string[];
                            clave: string;
                            critica: boolean;
                            exige_aparato: boolean;
                            magnitud: string | null;
                            max: number | null;
                            max_incluido: boolean;
                            metodo: string;
                            min: number | null;
                            min_incluido: boolean;
                            nombre: string;
                            nominal: number | null;
                            opciones: string[];
                            /** @enum {string} */
                            regla: "simple" | "guarda";
                            /** @enum {string} */
                            tipo: "numero" | "si_no" | "lista" | "texto";
                            unidad: string;
                        }[];
                        corregidas: {
                            clave: string;
                            creado: string;
                            id: number;
                            incertidumbre: number | null;
                            instrumento: string | null;
                            instrumento_id: number | null;
                            motivo: string;
                            pieza: number;
                            /** @enum {string} */
                            resultado: "conforme" | "no_conforme" | "indeterminado";
                            sustituye_a: number | null;
                            texto: string;
                            usuario: string | null;
                            valor: number | null;
                        }[];
                        creado: string;
                        /** @enum {string} */
                        cuenta: "piezas" | "fallos";
                        decidido: string | null;
                        decidido_por: string | null;
                        /** @enum {string|null} */
                        decision: "aceptado" | "parcial" | "concesion" | "rechazado" | null;
                        /** @enum {string} */
                        estado: "abierto" | "por_decidir" | "decidido" | "anulado";
                        /** @description En cuál va, desde 0 */
                        etapa: number;
                        etapas: {
                            ac: number;
                            n: number;
                            re: number;
                        }[];
                        id: number;
                        inspector: string | null;
                        instrucciones: string;
                        lote: string;
                        medidas: {
                            clave: string;
                            creado: string;
                            id: number;
                            incertidumbre: number | null;
                            instrumento: string | null;
                            instrumento_id: number | null;
                            motivo: string;
                            pieza: number;
                            /** @enum {string} */
                            resultado: "conforme" | "no_conforme" | "indeterminado";
                            sustituye_a: number | null;
                            texto: string;
                            usuario: string | null;
                            valor: number | null;
                        }[];
                        motivo: string;
                        no_conformidad_id: number | null;
                        orden_id: number | null;
                        pedido_id: number | null;
                        piezas: number[];
                        plan: string;
                        plan_id: number;
                        puede_anular: boolean;
                        puede_decidir: boolean;
                        puede_medir: boolean;
                        repite_id: number | null;
                        repite_motivo: string;
                        repuesto: string | null;
                        /** @enum {string|null} */
                        resultado: "conforme" | "no_conforme" | "indeterminado" | null;
                        resumen: {
                            dudosas: number;
                            faltan: number;
                            malas: number;
                            /** @enum {string|null} */
                            resultado: "conforme" | "no_conforme" | "indeterminado" | null;
                            sigue: boolean;
                        };
                        revision_id: number | null;
                        terminado: string | null;
                        version: number;
                        visto_bueno: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postControlesByIdAnular: {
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
                    motivo: string;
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
    postControlesByIdDecidir: {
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
                    abrir_no_conformidad?: boolean;
                    aceptada?: number | null;
                    /** @enum {string} */
                    decision: "aceptado" | "parcial" | "concesion" | "rechazado";
                    motivo?: string;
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
    postControlesByIdMedidas: {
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
                    medidas: {
                        clave: string;
                        incertidumbre?: number | null;
                        instrumento_id?: number | null;
                        pieza: number;
                        texto?: string;
                        valor?: number | null;
                    }[];
                    motivo?: string;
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
    postControlesByIdOtraTanda: {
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
    postControlesByIdTerminar: {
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
    getControlesDe: {
        parameters: {
            query?: {
                orden_id?: number;
                revision_id?: number;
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
                        aceptada: number | null;
                        control_id: number | null;
                        /** @enum {string|null} */
                        decision: "aceptado" | "parcial" | "concesion" | "rechazado" | null;
                        /** @enum {string|null} */
                        estado: "abierto" | "por_decidir" | "decidido" | "anulado" | null;
                        nombre: string;
                        obligatorio: boolean;
                        plan_id: number;
                        /** @enum {string|null} */
                        resultado: "conforme" | "no_conforme" | "indeterminado" | null;
                        vale: boolean;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getControlesPlanes: {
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
                        activo: string | null;
                        activo_id: number | null;
                        clase: string | null;
                        clase_id: number | null;
                        id: number;
                        nombre: string;
                        /** @enum {string} */
                        para: "trabajo" | "recepcion";
                        repuesto: string | null;
                        repuesto_id: number | null;
                        repuesto_nombre: string | null;
                        retirado: boolean;
                        /** @enum {string|null} */
                        tipo_orden: "correctiva" | "preventiva" | "mejora" | null;
                        versiones: {
                            aprobada: string | null;
                            aprobada_por: string | null;
                            caracteristicas: {
                                buenas: string[];
                                clave: string;
                                critica: boolean;
                                exige_aparato: boolean;
                                magnitud: string | null;
                                max: number | null;
                                max_incluido: boolean;
                                metodo: string;
                                min: number | null;
                                min_incluido: boolean;
                                nombre: string;
                                nominal: number | null;
                                opciones: string[];
                                /** @enum {string} */
                                regla: "simple" | "guarda";
                                /** @enum {string} */
                                tipo: "numero" | "si_no" | "lista" | "texto";
                                unidad: string;
                            }[];
                            /** @enum {string} */
                            estado: "borrador" | "vigente" | "sustituida";
                            id: number;
                            instrucciones: string;
                            muestreo: {
                                /** @enum {string} */
                                cuenta: "piezas" | "fallos";
                                filas: {
                                    ac: number;
                                    hasta: number | null;
                                    mas: {
                                        ac: number;
                                        n: number;
                                        re: number;
                                    }[];
                                    n: number;
                                    re: number;
                                }[];
                                /** @enum {string} */
                                modo: "todo" | "fija" | "tabla";
                                norma: {
                                    aql: number | null;
                                    nivel: string;
                                    nombre: string;
                                    /** @enum {string} */
                                    severidad: "" | "normal" | "estricta" | "reducida";
                                } | null;
                            };
                            numero: number;
                            obligatorio: boolean;
                            preparada: string | null;
                            puede_aprobar: boolean;
                            visto_bueno: boolean;
                        }[];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postControlesPlanes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    caracteristicas: {
                        buenas?: string[];
                        critica?: boolean;
                        exige_aparato?: boolean;
                        magnitud?: string | null;
                        max?: number | null;
                        max_incluido?: boolean;
                        metodo?: string;
                        min?: number | null;
                        min_incluido?: boolean;
                        nombre: string;
                        nominal?: number | null;
                        opciones?: string[];
                        /** @enum {string} */
                        regla?: "simple" | "guarda";
                        /** @enum {string} */
                        tipo: "numero" | "si_no" | "lista" | "texto";
                        unidad?: string;
                    }[];
                    clase_id?: number | null;
                    instrucciones?: string;
                    muestreo?: {
                        /** @enum {string} */
                        cuenta?: "piezas" | "fallos";
                        filas: {
                            ac: number;
                            hasta: number | null;
                            mas?: {
                                ac: number;
                                n: number;
                                re: number;
                            }[];
                            n: number;
                            re?: number;
                        }[];
                        /** @enum {string} */
                        modo: "todo" | "fija" | "tabla";
                        norma?: {
                            aql: number | null;
                            nivel: string;
                            nombre: string;
                            /** @enum {string} */
                            severidad: "" | "normal" | "estricta" | "reducida";
                        } | null;
                    };
                    nombre: string;
                    obligatorio?: boolean;
                    /** @enum {string} */
                    para: "trabajo" | "recepcion";
                    repuesto_id?: number | null;
                    /** @enum {string|null} */
                    tipo_orden?: "correctiva" | "preventiva" | "mejora" | null;
                    visto_bueno?: boolean;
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
    putControlesPlanesById: {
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
                    caracteristicas: {
                        buenas?: string[];
                        critica?: boolean;
                        exige_aparato?: boolean;
                        magnitud?: string | null;
                        max?: number | null;
                        max_incluido?: boolean;
                        metodo?: string;
                        min?: number | null;
                        min_incluido?: boolean;
                        nombre: string;
                        nominal?: number | null;
                        opciones?: string[];
                        /** @enum {string} */
                        regla?: "simple" | "guarda";
                        /** @enum {string} */
                        tipo: "numero" | "si_no" | "lista" | "texto";
                        unidad?: string;
                    }[];
                    instrucciones?: string;
                    muestreo?: {
                        /** @enum {string} */
                        cuenta?: "piezas" | "fallos";
                        filas: {
                            ac: number;
                            hasta: number | null;
                            mas?: {
                                ac: number;
                                n: number;
                                re: number;
                            }[];
                            n: number;
                            re?: number;
                        }[];
                        /** @enum {string} */
                        modo: "todo" | "fija" | "tabla";
                        norma?: {
                            aql: number | null;
                            nivel: string;
                            nombre: string;
                            /** @enum {string} */
                            severidad: "" | "normal" | "estricta" | "reducida";
                        } | null;
                    };
                    obligatorio?: boolean;
                    visto_bueno?: boolean;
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
    postControlesPlanesByIdEstado: {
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
                    accion: "aprobar" | "descartar" | "retirar" | "recuperar";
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
    getCopias: {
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
                        /** @description Lo que hay que avisar, si algo va mal */
                        alerta: string | null;
                        /** @description Horas sin una copia buena a partir de las que se avisa */
                        max_horas: number;
                        registro: {
                            bytes: number | null;
                            copia: string;
                            creado: string;
                            detalle: string;
                            /** @enum {string} */
                            entorno: "produccion" | "prueba";
                            id: number;
                            /** @enum {string} */
                            operacion: "crear" | "comprobar" | "restaurar";
                            origen: string;
                            /** @enum {string} */
                            resultado: "bien" | "mal";
                            segundos: number | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postCopiasRegistro: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    bytes?: number;
                    copia?: string;
                    detalle?: string;
                    /** @enum {string} */
                    entorno: "produccion" | "prueba";
                    /** @description Lo vieja que era la copia al restaurarla, en horas */
                    horas_copia?: number;
                    /** @enum {string} */
                    operacion: "crear" | "comprobar" | "restaurar";
                    origen?: string;
                    /** @enum {string} */
                    resultado: "bien" | "mal";
                    segundos?: number;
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
                    "application/json": {
                        id: number;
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
                            asignado_id: number | null;
                            creada: string;
                            criticidad: string;
                            dias_abierta: number;
                            estado: string;
                            id: number;
                            modalidad: string;
                            prioridad: number;
                            /** @enum {integer} */
                            riesgo: 0 | 1;
                            sigue_mal: boolean;
                            titulo: string;
                            vence: string | null;
                        }[];
                        pasados: {
                            activo_codigo: string;
                            area: string;
                            creado: string;
                            id: number;
                            persona: string | null;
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
    getCostes: {
        parameters: {
            query?: {
                anio?: number;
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
                        anio: number;
                        /** @description Lo que ya se ha decidido gastar ese año y no se ha gastado todavía */
                        comprometido: {
                            cuotas: number;
                            trabajos: number;
                        };
                        /** @description Qué parte de lo gastado son cuotas de contratos */
                        cuotas: number;
                        /** @description Positiva si se gasta más de lo previsto; null sin presupuesto */
                        desviacion_pct: number | null;
                        /** @description El presupuesto menos lo gastado y lo comprometido, más lo recuperado. Null sin presupuesto */
                        disponible: number | null;
                        /** @description Órdenes terminadas de las que no se sabe todo lo que han costado */
                        faltan_datos: {
                            activo_codigo: string;
                            id: number;
                            sin_factura: boolean;
                            sin_tarifa: boolean;
                            titulo: string;
                        }[];
                        por_maquina: {
                            activo_id: number;
                            codigo: string;
                            externo: number;
                            mano_obra: number;
                            nombre: string;
                            otros_materiales: number;
                            presupuesto: number | null;
                            repuestos: number;
                            total: number;
                        }[];
                        por_mes: {
                            externo: number;
                            mano_obra: number;
                            mes: string;
                            otros_materiales: number;
                            presupuesto: number;
                            repuestos: number;
                            total: number;
                        }[];
                        por_tipo: {
                            correctiva: {
                                externo: number;
                                mano_obra: number;
                                otros_materiales: number;
                                repuestos: number;
                                total: number;
                            };
                            general: {
                                externo: number;
                                mano_obra: number;
                                otros_materiales: number;
                                repuestos: number;
                                total: number;
                            };
                            mejora: {
                                externo: number;
                                mano_obra: number;
                                otros_materiales: number;
                                repuestos: number;
                                total: number;
                            };
                            preventiva: {
                                externo: number;
                                mano_obra: number;
                                otros_materiales: number;
                                repuestos: number;
                                total: number;
                            };
                        };
                        presupuesto: number;
                        real: number;
                        /** @description Lo que ha vuelto en abonos y garantías. No está restado de lo gastado */
                        recuperado: number;
                        /** @description Lo gastado que no es de ninguna máquina concreta */
                        sin_maquina: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getCostesCargos: {
        parameters: {
            query?: {
                anio?: number;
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
                        activo_codigo: string | null;
                        activo_id: number | null;
                        anulado: string | null;
                        anulado_motivo: string;
                        /** @enum {string} */
                        clase: "gasto" | "cuota" | "recuperacion";
                        cobertura_id: number | null;
                        concepto: string;
                        creado_por: string | null;
                        documento: string;
                        fecha: string;
                        id: number;
                        importe: number;
                        orden_id: number | null;
                        /** @enum {string} */
                        partida: "materiales" | "externo";
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postCostesCargos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    /** @enum {string} */
                    clase: "gasto" | "recuperacion";
                    concepto: string;
                    documento?: string;
                    fecha: string;
                    importe: number;
                    orden_id?: number | null;
                    /** @enum {string} */
                    partida: "materiales" | "externo";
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
    postCostesCargosByIdAnular: {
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
                    motivo: string;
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
    getCostesPresupuestos: {
        parameters: {
            query?: {
                anio?: number;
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
                        activo_codigo: string | null;
                        activo_id: number | null;
                        anio: number;
                        id: number;
                        importe: number;
                        notas: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putCostesPresupuestos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    anio: number;
                    importe: number;
                    notas?: string;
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
    deleteCostesPresupuestosById: {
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
    getCriticidadMetodo: {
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
                        criterios: {
                            clave: string;
                            nombre: string;
                            peso: number;
                            /** @description Desde cuántos puntos hace crítica la máquina por sí solo */
                            veto: number | null;
                        }[];
                        limites: {
                            alta: number;
                            critica: number;
                            media: number;
                        };
                        puede_cambiar: boolean;
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putCriticidadMetodo: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    criterios: {
                        clave: string;
                        nombre: string;
                        peso: number;
                        /** @description Desde cuántos puntos hace crítica la máquina por sí solo */
                        veto: number | null;
                    }[];
                    limites: {
                        alta: number;
                        critica: number;
                        media: number;
                    };
                    motivo: string;
                    version: number;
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
    getCuentasTecnicas: {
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
                        credencial_desde: string | null;
                        estado_cuenta: components["schemas"]["EstadoCuenta"];
                        finalidad: string;
                        id: number;
                        nombre: string;
                        responsable: string | null;
                        responsable_id: number | null;
                        rol: components["schemas"]["Rol"];
                        ultima_conexion: string | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postCuentasTecnicas: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    finalidad: string;
                    nombre: string;
                    responsable_id: number;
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
                    "application/json": components["schemas"]["Credencial"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postCuentasTecnicasByIdRotar: {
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
                    "application/json": components["schemas"]["Credencial"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getDatos: {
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
                        grupo: string;
                        tablas: {
                            clave: string;
                            nombre: string;
                            total: number;
                            uso: string;
                        }[];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getDatosByTabla: {
        parameters: {
            query?: {
                buscar?: string;
                pagina?: number;
                por_pagina?: number;
            };
            header?: never;
            path: {
                tabla: string;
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
                        columnas: {
                            nombre: string;
                            /** @enum {string} */
                            tipo: "texto" | "numero" | "importe" | "fecha" | "fecha_hora" | "si_no" | "accion" | "permisos";
                        }[];
                        filas: {
                            /** @description Una por columna, en el mismo orden */
                            celdas: (string | number | null)[];
                            /** @description La pantalla donde se cambia esta fila, o null */
                            enlace: string | null;
                            /** @description Una por columna. Si la celda es el nombre de una persona, su id; si no, null */
                            personas: (number | null)[];
                        }[];
                        nombre: string;
                        pagina: number;
                        /** @description La pantalla del programa donde se añaden y se cambian estos datos */
                        pantalla: string;
                        por_pagina: number;
                        total: number;
                        uso: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getDelegaciones: {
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
                        beneficiario: string;
                        beneficiario_id: number;
                        desde: string;
                        hasta: string;
                        id: number;
                        motivo: string;
                        otorgante: string;
                        otorgante_id: number;
                        permisos: components["schemas"]["Permiso"][];
                        revocada: string | null;
                        vigente: boolean;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postDelegaciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    beneficiario_id: number;
                    desde?: string | null;
                    hasta: string;
                    motivo: string;
                    permisos: components["schemas"]["Permiso"][];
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
    postDelegacionesByIdRevocar: {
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
    getDelegacionesDelegables: {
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
                    "application/json": components["schemas"]["Permiso"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getDelegacionesPersonas: {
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
                        id: number;
                        nombre: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getDocumentos: {
        parameters: {
            query?: {
                /** @description Solo los que valen para esa máquina */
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
                    "application/json": {
                        abierta: {
                            /** @enum {string} */
                            estado: "borrador" | "en_revision";
                            numero: number;
                        } | null;
                        caduca: string | null;
                        codigo: string;
                        critico: boolean;
                        fabricante: string;
                        general: boolean;
                        id: number;
                        palabras: string;
                        /** @description Las máquinas y clases para las que vale */
                        para: string;
                        referencia: string;
                        responsable: string | null;
                        revisar: string | null;
                        /** @enum {string} */
                        situacion: "vigente" | "caducado" | "programado" | "retirado" | "en_revision" | "borrador";
                        /** @enum {string} */
                        tipo: "manual" | "plano" | "esquema" | "ficha" | "certificado" | "instruccion" | "procedimiento" | "protocolo" | "software" | "registro" | "normativa" | "otro";
                        titulo: string;
                        /** @description La revisión que vale hoy */
                        vigente: number | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postDocumentos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activos?: number[];
                    clases?: number[];
                    codigo: string;
                    /** @description De seguridad: no lo aprueba quien lo prepara */
                    critico?: boolean;
                    fabricante?: string;
                    /** @description Vale para toda la organización */
                    general?: boolean;
                    /** @enum {string} */
                    idioma?: "es" | "ca" | "en" | "de" | "fr" | "it" | "pt" | "otro";
                    palabras?: string;
                    /** @enum {string} */
                    procedencia: "interno" | "fabricante" | "proveedor" | "autoridad" | "externo" | "desconocido";
                    /** @description La del fabricante o de quien lo edita */
                    referencia?: string;
                    responsable_id?: number | null;
                    /** @enum {string} */
                    tipo: "manual" | "plano" | "esquema" | "ficha" | "certificado" | "instruccion" | "procedimiento" | "protocolo" | "software" | "registro" | "normativa" | "otro";
                    titulo: string;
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
    getDocumentosById: {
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
                        activos: {
                            codigo: string;
                            id: number;
                            nombre: string;
                        }[];
                        clases: {
                            id: number;
                            nombre: string;
                        }[];
                        codigo: string;
                        critico: boolean;
                        eventos: {
                            creado: string;
                            id: number;
                            motivo: string;
                            numero: number | null;
                            persona: string | null;
                            /** @enum {string} */
                            tipo: "enviada" | "devuelta" | "publicada" | "retirado" | "descartada";
                        }[];
                        fabricante: string;
                        general: boolean;
                        id: number;
                        /** @enum {string} */
                        idioma: "es" | "ca" | "en" | "de" | "fr" | "it" | "pt" | "otro";
                        /** @description Por qué esta persona no puede aprobar la revisión enviada; vacío si puede */
                        no_puede_aprobar: string;
                        palabras: string;
                        /** @enum {string} */
                        procedencia: "interno" | "fabricante" | "proveedor" | "autoridad" | "externo" | "desconocido";
                        puede_editar: boolean;
                        referencia: string;
                        responsable: string | null;
                        responsable_id: number | null;
                        retirado: string | null;
                        retirado_motivo: string;
                        revisiones: {
                            aprobada_por: string | null;
                            archivos: {
                                huella: string | null;
                                id: number;
                                nombre: string;
                                tipo: string;
                            }[];
                            autor: string | null;
                            caduca: string | null;
                            cambios: string;
                            contenido: string;
                            emision: string | null;
                            enlace: string;
                            /** @enum {string} */
                            estado: "borrador" | "en_revision" | "publicada";
                            id: number;
                            numero: number;
                            publicada: string | null;
                            revisar: string | null;
                            /** @description Es la que vale hoy */
                            vale: boolean;
                            vigor_desde: string | null;
                            /** @description El primer día en que ya no vale */
                            vigor_hasta: string | null;
                        }[];
                        /** @enum {string} */
                        situacion: "vigente" | "caducado" | "programado" | "retirado" | "en_revision" | "borrador";
                        /** @enum {string} */
                        tipo: "manual" | "plano" | "esquema" | "ficha" | "certificado" | "instruccion" | "procedimiento" | "protocolo" | "software" | "registro" | "normativa" | "otro";
                        titulo: string;
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putDocumentosById: {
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
                    activos?: number[];
                    clases?: number[];
                    codigo: string;
                    /** @description De seguridad: no lo aprueba quien lo prepara */
                    critico?: boolean;
                    fabricante?: string;
                    /** @description Vale para toda la organización */
                    general?: boolean;
                    /** @enum {string} */
                    idioma?: "es" | "ca" | "en" | "de" | "fr" | "it" | "pt" | "otro";
                    palabras?: string;
                    /** @enum {string} */
                    procedencia: "interno" | "fabricante" | "proveedor" | "autoridad" | "externo" | "desconocido";
                    /** @description La del fabricante o de quien lo edita */
                    referencia?: string;
                    responsable_id?: number | null;
                    /** @enum {string} */
                    tipo: "manual" | "plano" | "esquema" | "ficha" | "certificado" | "instruccion" | "procedimiento" | "protocolo" | "software" | "registro" | "normativa" | "otro";
                    titulo: string;
                    /** @description La que se estaba viendo */
                    version: number;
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
    postDocumentosByIdAprobar: {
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
                    caduca?: string | null;
                    /** Format: date */
                    revisar?: string | null;
                    /** @description La que se estaba viendo */
                    version: number;
                    /** Format: date */
                    vigor_desde?: string;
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
    putDocumentosByIdBorrador: {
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
                    cambios: string;
                    contenido?: string;
                    /** Format: date */
                    emision?: string | null;
                    /** @description Dirección https del original */
                    enlace?: string;
                    /** @description La que se estaba viendo */
                    version: number;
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
    deleteDocumentosByIdBorrador: {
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
                        /** @description Nunca se había publicado y se ha borrado el documento entero */
                        borrado: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postDocumentosByIdDevolver: {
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
                    motivo: string;
                    /** @description La que se estaba viendo */
                    version: number;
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
    postDocumentosByIdEnviar: {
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
                    /** @description La que se estaba viendo */
                    version: number;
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
    postDocumentosByIdRetirar: {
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
                    motivo: string;
                    riesgo?: boolean;
                    /** @description La que se estaba viendo */
                    version: number;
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
                        /** @description Personas con trabajos abiertos a las que se avisa */
                        avisados: number;
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postDocumentosByIdRevisiones: {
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
                    /** @description Qué cambia y por qué */
                    cambios: string;
                    /** @description Con el texto y los archivos de la última */
                    copiar?: boolean;
                    /** @description La que se estaba viendo */
                    version: number;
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
    getEmergencia: {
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
                        acceso: {
                            desde: string;
                            /** @enum {string} */
                            estado: "en_curso" | "por_revisar" | "revisado";
                            hasta: string;
                            id: number;
                            motivo: string;
                        } | null;
                        designada: boolean;
                        horas_maximas: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postEmergencia: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    horas?: number;
                    motivo: string;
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
                        hasta: string;
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postEmergenciaByIdRevisar: {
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
                    justificado: boolean;
                    nota: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postEmergenciaByIdTerminar: {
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
                        ok: boolean;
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
    postEntrarSegundoFactor: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description El de la aplicación de autenticación o uno de recuperación */
                    codigo: string;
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
    getEntregas: {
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
                        faltan: string[];
                        id: number;
                        no_conformes: number;
                        no_vueltas: number;
                        nombre: string;
                        por_cambiar: number;
                        sigue: boolean;
                        sin_comprobar: number;
                        sin_responder: number;
                        tiene: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postEntregas: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    almacen_id?: number | null;
                    cantidad?: number;
                    estado?: string;
                    instrumento_id?: number | null;
                    lote_id?: number | null;
                    /** @enum {string} */
                    modo: "suyo" | "prestamo" | "gasto";
                    persona_id: number;
                    repuesto_id?: number | null;
                    vuelve?: string | null;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postEntregasByIdRespuesta: {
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
                    nota?: string;
                    /** @enum {string} */
                    respuesta: "recibido" | "no_conforme";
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
    postEntregasByIdSucesos: {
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
                    almacen_id?: number | null;
                    cantidad?: number;
                    nota?: string;
                    persona_id?: number | null;
                    /** @enum {string} */
                    que: "devuelve" | "danado" | "perdido" | "desechado" | "pasa" | "amplia" | "comprueba";
                    vuelve?: string | null;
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
    postEntregasComprobar: {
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
                        personas: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getEntregasDotaciones: {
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
                        id: number;
                        lineas: {
                            cantidad: number;
                            epi: string | null;
                            nombre: string;
                            repuesto_id: number | null;
                        }[];
                        motivo: string;
                        nombre: string;
                        personas: number[];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postEntregasDotaciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    lineas: {
                        cantidad?: number;
                        epi?: string | null;
                        repuesto_id?: number | null;
                    }[];
                    motivo: string;
                    nombre: string;
                    personas: number[];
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putEntregasDotacionesById: {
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
                    lineas: {
                        cantidad?: number;
                        epi?: string | null;
                        repuesto_id?: number | null;
                    }[];
                    motivo: string;
                    nombre: string;
                    personas: number[];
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
    deleteEntregasDotacionesById: {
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
    getEntregasMias: {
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
                        dotacion: {
                            cantidad: number;
                            falta: number;
                            nombre: string;
                            tiene: number;
                        }[];
                        entregas: {
                            cambiar: string | null;
                            cantidad: number;
                            codigo: string;
                            comprobado: string | null;
                            entregado_por: string | null;
                            estado: string;
                            fecha: string;
                            id: number;
                            instrumento_id: number | null;
                            lote: string | null;
                            /** @enum {string} */
                            modo: "suyo" | "prestamo" | "gasto";
                            nombre: string;
                            quedan: number;
                            repuesto_id: number | null;
                            respondido: string | null;
                            /** @enum {string|null} */
                            respuesta: "recibido" | "no_conforme" | null;
                            respuesta_nota: string;
                            sucesos: {
                                cantidad: number;
                                creado: string;
                                nota: string;
                                /** @enum {string} */
                                que: "devuelve" | "danado" | "perdido" | "desechado" | "pasa" | "amplia" | "comprueba";
                                usuario: string | null;
                            }[];
                            talla: string;
                            unidad: string;
                            vuelve: string | null;
                        }[];
                        nombre: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getEntregasPersonasById: {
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
                        dotacion: {
                            cantidad: number;
                            falta: number;
                            nombre: string;
                            tiene: number;
                        }[];
                        entregas: {
                            cambiar: string | null;
                            cantidad: number;
                            codigo: string;
                            comprobado: string | null;
                            entregado_por: string | null;
                            estado: string;
                            fecha: string;
                            id: number;
                            instrumento_id: number | null;
                            lote: string | null;
                            /** @enum {string} */
                            modo: "suyo" | "prestamo" | "gasto";
                            nombre: string;
                            quedan: number;
                            repuesto_id: number | null;
                            respondido: string | null;
                            /** @enum {string|null} */
                            respuesta: "recibido" | "no_conforme" | null;
                            respuesta_nota: string;
                            sucesos: {
                                cantidad: number;
                                creado: string;
                                nota: string;
                                /** @enum {string} */
                                que: "devuelve" | "danado" | "perdido" | "desechado" | "pasa" | "amplia" | "comprueba";
                                usuario: string | null;
                            }[];
                            talla: string;
                            unidad: string;
                            vuelve: string | null;
                        }[];
                        nombre: string;
                    };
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
    getEstudios: {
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
                        activo: string | null;
                        activo_id: number | null;
                        archivado: boolean;
                        caracteristica: string;
                        creado: string;
                        de_maquina: boolean;
                        /** @enum {string} */
                        grafico: "x_mr" | "x_r" | "x_s" | "p" | "np" | "c" | "u";
                        id: number;
                        nombre: string;
                        plan: string | null;
                        plan_id: number | null;
                        puntos: number;
                        ultimo: string | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postEstudios: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    caracteristica: string;
                    condiciones?: string;
                    de_maquina?: boolean;
                    /** @enum {string} */
                    grafico: "x_mr" | "x_r" | "x_s" | "p" | "np" | "c" | "u";
                    max?: number | null;
                    min?: number | null;
                    nombre: string;
                    objetivo?: number | null;
                    plan_id?: number | null;
                    por_que?: string;
                    reglas?: ("fuera" | "nueve" | "seis" | "dos_de_tres" | "cuatro_de_cinco")[];
                    tamano?: number;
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
    getEstudiosById: {
        parameters: {
            query?: {
                con_apartados?: number;
            };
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
                        activo: string | null;
                        activo_id: number | null;
                        archivado: boolean;
                        capacidad?: {
                            avisos: ("pocos" | "inestable" | "no_normal" | "dependiente")[];
                            cp: number | null;
                            cpk: number | null;
                            maximo: number;
                            media: number;
                            minimo: number;
                            n: number;
                            normalidad?: {
                                a2: number;
                                p: number;
                            };
                            pp: number | null;
                            ppk: number | null;
                            sigma_dentro: number;
                            sigma_total: number;
                        };
                        caracteristica: string;
                        concluido: string | null;
                        concluido_por: string | null;
                        conclusion: string;
                        condiciones: string;
                        creado: string;
                        datos: {
                            apartado: boolean;
                            apartado_por: string | null;
                            control_id: number | null;
                            fecha: string;
                            motivo: string;
                            nota: string;
                            nota_por: string | null;
                            numero: number;
                            tamano: number | null;
                            valores: number[];
                        }[];
                        de_maquina: boolean;
                        /** @enum {string} */
                        grafico: "x_mr" | "x_r" | "x_s" | "p" | "np" | "c" | "u";
                        id: number;
                        limites: {
                            aprobado_por: string | null;
                            centro: number;
                            creado: string;
                            hasta: number;
                            motivo: string;
                            numero: number;
                            puntos: number;
                            sigma: number | null;
                        }[];
                        max: number | null;
                        min: number | null;
                        nombre: string;
                        objetivo: number | null;
                        plan: string | null;
                        plan_id: number | null;
                        por_que: string;
                        principal?: {
                            centro: number;
                            puntos: {
                                apartado: boolean;
                                lic: number;
                                lsc: number;
                                numero: number;
                                senales: ("fuera" | "nueve" | "seis" | "dos_de_tres" | "cuatro_de_cinco")[];
                                valor: number;
                            }[];
                        };
                        puede: boolean;
                        puntos: number;
                        reglas: ("fuera" | "nueve" | "seis" | "dos_de_tres" | "cuatro_de_cinco")[];
                        tamano: number;
                        ultimo: string | null;
                        unidad: string;
                        variacion?: {
                            centro: number;
                            puntos: {
                                apartado: boolean;
                                lic: number;
                                lsc: number;
                                numero: number;
                                senales: ("fuera" | "nueve" | "seis" | "dos_de_tres" | "cuatro_de_cinco")[];
                                valor: number;
                            }[];
                        };
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putEstudiosById: {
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
                    condiciones?: string;
                    max?: number | null;
                    min?: number | null;
                    nombre: string;
                    objetivo?: number | null;
                    reglas?: ("fuera" | "nueve" | "seis" | "dos_de_tres" | "cuatro_de_cinco")[];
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
    postEstudiosByIdConclusion: {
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
                    texto: string;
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
    postEstudiosByIdEstado: {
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
                    archivado: boolean;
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
    postEstudiosByIdLimites: {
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
                    motivo: string;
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
    postEstudiosByIdPuntos: {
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
                    fecha?: string;
                    filas: number[][];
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
                        nuevos: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putEstudiosByIdPuntosByNumero: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                numero: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    apartado: boolean;
                    motivo?: string;
                    nota?: string;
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
    postEstudiosByIdTraer: {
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
                        nuevos: number;
                        saltados: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getExpedientes: {
        parameters: {
            query?: {
                estado?: "abierto" | "en_curso" | "en_espera" | "resuelto" | "cerrado";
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
                        abierto_por: string;
                        abierto_por_id: number;
                        actualizado: string;
                        ambito: string;
                        asignado: string | null;
                        asignado_id: number | null;
                        cerrado: string | null;
                        clase: string;
                        creado: string;
                        entorno: string;
                        /** @enum {string} */
                        estado: "abierto" | "en_curso" | "en_espera" | "resuelto" | "cerrado";
                        fuera_de_plazo: boolean;
                        id: number;
                        modulo: string;
                        nivel: number;
                        organizacion: string;
                        organizacion_id: number;
                        prioridad: number;
                        problema_id: number | null;
                        respondido: string | null;
                        resuelto: string | null;
                        /** @enum {string} */
                        tipo: "incidencia" | "problema" | "solicitud" | "consulta" | "mejora" | "seguridad" | "cambio" | "mantenimiento";
                        titulo: string;
                        vence_resolucion: string;
                        vence_respuesta: string;
                        version: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postExpedientes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    ambito?: string;
                    clase?: string;
                    descripcion?: string;
                    modulo?: string;
                    prioridad: number;
                    /** @enum {string} */
                    tipo: "incidencia" | "problema" | "solicitud" | "consulta" | "mejora" | "seguridad" | "cambio" | "mantenimiento";
                    titulo: string;
                };
            };
        };
        responses: {
            /** @description Abierto */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getExpedientesById: {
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
                        abierto_por: string;
                        abierto_por_id: number;
                        actualizado: string;
                        ambito: string;
                        asignado: string | null;
                        asignado_id: number | null;
                        causa_raiz: string;
                        cerrado: string | null;
                        clase: string;
                        conocimiento: boolean;
                        correccion: string;
                        creado: string;
                        descripcion: string;
                        entorno: string;
                        entradas: {
                            creado: string;
                            id: number;
                            texto: string;
                            /** @enum {string} */
                            tipo: "mensaje" | "interna" | "evidencia" | "estado" | "asignacion" | "escalado";
                            usuario: string | null;
                            usuario_id: number | null;
                        }[];
                        /** @enum {string} */
                        estado: "abierto" | "en_curso" | "en_espera" | "resuelto" | "cerrado";
                        fuera_de_plazo: boolean;
                        id: number;
                        modulo: string;
                        nivel: number;
                        organizacion: string;
                        organizacion_id: number;
                        prioridad: number;
                        problema_id: number | null;
                        respondido: string | null;
                        resuelto: string | null;
                        solucion: string;
                        /** @enum {string} */
                        tipo: "incidencia" | "problema" | "solicitud" | "consulta" | "mejora" | "seguridad" | "cambio" | "mantenimiento";
                        titulo: string;
                        vence_resolucion: string;
                        vence_respuesta: string;
                        version: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postExpedientesByIdAsignar: {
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
                    asignado_id: number;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postExpedientesByIdEntradas: {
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
                    texto: string;
                    /** @enum {string} */
                    tipo: "mensaje" | "interna" | "evidencia";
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
                    "application/json": {
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postExpedientesByIdEscalar: {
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
                    motivo: string;
                    problema_id?: number;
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
                        id: number;
                        nivel: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postExpedientesByIdEstado: {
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
                    causa_raiz?: string;
                    conocimiento?: boolean;
                    correccion?: string;
                    /** @enum {string} */
                    estado: "abierto" | "en_curso" | "en_espera" | "resuelto" | "cerrado";
                    motivo?: string;
                    solucion?: string;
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
                        estado: "abierto" | "en_curso" | "en_espera" | "resuelto" | "cerrado";
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getExpedientesConocimiento: {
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
                        causa_raiz: string;
                        id: number;
                        modulo: string;
                        resuelto: string | null;
                        solucion: string;
                        /** @enum {string} */
                        tipo: "incidencia" | "problema" | "solicitud" | "consulta" | "mejora" | "seguridad" | "cambio" | "mantenimiento";
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getGamas: {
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
                        codigo: string;
                        descripcion: string;
                        especialidad: string;
                        horas_estimadas: number | null;
                        id: number;
                        nombre: string;
                        planes: number;
                        repuestos: number;
                        tareas: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postGamas: {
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
                    descripcion?: string;
                    especialidad?: string;
                    horas_estimadas?: number | null;
                    nombre: string;
                    repuestos?: {
                        cantidad?: number;
                        repuesto_id: number;
                    }[];
                    tareas?: {
                        maximo?: number | null;
                        minimo?: number | null;
                        texto: string;
                        /** @enum {string} */
                        tipo?: "check" | "medida";
                        unidad?: string;
                    }[];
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
    getGamasById: {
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
                        /** @enum {integer} */
                        activo: 0 | 1;
                        codigo: string;
                        descripcion: string;
                        especialidad: string;
                        horas_estimadas: number | null;
                        id: number;
                        nombre: string;
                        repuestos: {
                            cantidad: number;
                            codigo: string;
                            descripcion: string;
                            repuesto_id: number;
                            unidad: string;
                        }[];
                        tareas: {
                            maximo: number | null;
                            minimo: number | null;
                            texto: string;
                            /** @enum {string} */
                            tipo: "check" | "medida";
                            unidad: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putGamasById: {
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
                    descripcion?: string;
                    especialidad?: string;
                    horas_estimadas?: number | null;
                    nombre: string;
                    repuestos?: {
                        cantidad?: number;
                        repuesto_id: number;
                    }[];
                    tareas?: {
                        maximo?: number | null;
                        minimo?: number | null;
                        texto: string;
                        /** @enum {string} */
                        tipo?: "check" | "medida";
                        unidad?: string;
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
    postImportarActivos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Nombre del archivo, para reconocer la carga en el historial */
                    archivo?: string;
                    filas: {
                        [key: string]: string | number | boolean | null;
                    }[];
                    /** @description Solo comprobar, sin crear nada */
                    validar?: boolean;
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
                    "application/json": components["schemas"]["ResultadoImportacion"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getImportarHistorial: {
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
                        archivo: string;
                        creada: string;
                        creada_por: string | null;
                        creadas: number;
                        encontradas: number | null;
                        filas: number;
                        id: number;
                        /** @enum {string} */
                        tipo: "activos" | "repuestos";
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postImportarRepuestos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Nombre del archivo, para reconocer la carga en el historial */
                    archivo?: string;
                    filas: {
                        [key: string]: string | number | boolean | null;
                    }[];
                    /** @description Solo comprobar, sin crear nada */
                    validar?: boolean;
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
                    "application/json": components["schemas"]["ResultadoImportacion"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIndicadoresByCodigoDetalle: {
        parameters: {
            query?: {
                activo_id?: number;
                desde?: string;
                hasta?: string;
            };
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
                    "application/json": {
                        dato: string;
                        enlace: string;
                        fecha: string;
                        texto: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIndicadoresCatalogo: {
        parameters: {
            query?: {
                activo_id?: number;
                desde?: string;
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
                        desde: string;
                        hasta: string;
                        lista: {
                            anterior: number | null;
                            codigo: string;
                            componentes: {
                                nombre: string;
                                valor: number;
                            }[];
                            con_objetivo: boolean;
                            /** @enum {string} */
                            cuenta: "periodo" | "corte";
                            /** @enum {string|null} */
                            cumple: "bien" | "aviso" | "mal" | null;
                            decimales: number;
                            /** @enum {string} */
                            estado: "valido" | "parcial" | "no_evaluable";
                            familia: string;
                            formula: string;
                            fuera: string;
                            nombre: string;
                            norma: string;
                            nota: string;
                            objetivo: components["schemas"]["ObjetivoIndicador"] | null;
                            por_maquina: boolean;
                            /** @enum {string} */
                            sentido: "sube" | "baja" | "sin";
                            sin_datos: string;
                            unidad: string;
                            valor: number | null;
                            version: number;
                        }[];
                        puede_cambiar: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIndicadoresCierres: {
        parameters: {
            query?: {
                mes?: string;
                revision?: number;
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
                        lista: {
                            componentes: {
                                nombre: string;
                                valor: number;
                            }[];
                            /** @enum {string|null} */
                            cumple: "bien" | "aviso" | "mal" | null;
                            decimales: number;
                            /** @enum {string} */
                            estado: "valido" | "parcial" | "no_evaluable";
                            familia: string;
                            hoy: number | null;
                            indicador: string;
                            meta: number | null;
                            nombre: string;
                            otra_formula: boolean;
                            unidad: string;
                            valor: number | null;
                            version: number;
                        }[];
                        mes: string | null;
                        meses: {
                            creado: string;
                            mes: string;
                            motivo: string;
                            revision: number;
                            usuario: string | null;
                        }[];
                        puede_cambiar: boolean;
                        revision: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postIndicadoresCierres: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    mes: string;
                    motivo: string;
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
                        revision: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIndicadoresDisponibilidad: {
        parameters: {
            query?: {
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
                        desde: string;
                        hasta: string;
                        maquinas: {
                            activo_id: number;
                            disponibilidad: number | null;
                            horas_funcionamiento: number;
                            horas_parada: number;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIndicadoresObjetivos: {
        parameters: {
            query?: {
                dia?: string;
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
                    "application/json": components["schemas"]["ObjetivoIndicador"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putIndicadoresObjetivos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    desde: string;
                    indicador: string;
                    limite?: number | null;
                    meta: number | null;
                    motivo: string;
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
    getInstrumentos: {
        parameters: {
            query?: {
                magnitud?: string;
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
                    "application/json": components["schemas"]["Instrumento"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInstrumentos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    cada_meses: number;
                    cada_motivo: string;
                    clase?: string;
                    codigo: string;
                    custodio_id?: number | null;
                    error_maximo: number;
                    es_patron?: boolean;
                    incertidumbre_maxima?: number | null;
                    magnitud: string;
                    nombre: string;
                    numero_serie?: string;
                    rango_max?: number | null;
                    rango_min?: number | null;
                    /** @enum {string} */
                    regla?: "simple" | "guarda";
                    repuesto_id?: number | null;
                    resolucion?: number | null;
                    restriccion?: string;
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
    getInstrumentosById: {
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
                    "application/json": components["schemas"]["Instrumento"] & {
                        actuaciones: {
                            anulada: string | null;
                            anulada_motivo: string;
                            certificado: string;
                            condiciones: string;
                            error_maximo: number;
                            fecha: string;
                            id: number;
                            metodo: string;
                            nota: string;
                            patron: string | null;
                            patron_id: number | null;
                            proveedor: string | null;
                            proveedor_id: number | null;
                            /** @enum {string} */
                            regla: "simple" | "guarda";
                            /** @enum {string|null} */
                            resultado: "conforme" | "no_conforme" | "indeterminado" | null;
                            /** @enum {string|null} */
                            resultado_antes: "conforme" | "no_conforme" | "indeterminado" | null;
                            resultados: {
                                error: number;
                                factor_k: number | null;
                                incertidumbre: number | null;
                                indicacion: number;
                                /** @enum {string} */
                                momento: "antes" | "despues";
                                referencia: number;
                            }[];
                            /** @enum {string} */
                            tipo: "calibracion" | "verificacion" | "ajuste";
                            usuario: string | null;
                            vence: string | null;
                        }[];
                        derivas: {
                            llega: string | null;
                            medidas: {
                                error: number;
                                fecha: string;
                            }[];
                            por_ano: number | null;
                            referencia: number;
                        }[];
                        impactos: {
                            activo: string;
                            /** @enum {string|null} */
                            evaluacion: "vale" | "repetir" | "no_vale" | null;
                            fecha: string;
                            id: number;
                            nota: string;
                            punto: string;
                            punto_id: number;
                            usuario: string | null;
                            valor: number;
                        }[];
                        puede_cambiar: boolean;
                        sugerencia: {
                            meses: number;
                            /** @enum {string} */
                            motivo: "llego_mal" | "deriva" | "llega_bien";
                        } | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putInstrumentosById: {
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
                    cada_meses: number;
                    cada_motivo: string;
                    clase?: string;
                    codigo: string;
                    custodio_id?: number | null;
                    error_maximo: number;
                    es_patron?: boolean;
                    incertidumbre_maxima?: number | null;
                    magnitud: string;
                    nombre: string;
                    numero_serie?: string;
                    rango_max?: number | null;
                    rango_min?: number | null;
                    /** @enum {string} */
                    regla?: "simple" | "guarda";
                    repuesto_id?: number | null;
                    resolucion?: number | null;
                    restriccion?: string;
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
    postInstrumentosByIdActuaciones: {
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
                    certificado?: string;
                    condiciones?: string;
                    fecha: string;
                    metodo?: string;
                    nota?: string;
                    patron_id?: number | null;
                    proveedor_id?: number | null;
                    /** @enum {string|null} */
                    resultado?: "conforme" | "no_conforme" | "indeterminado" | null;
                    resultados?: {
                        factor_k?: number | null;
                        incertidumbre?: number | null;
                        indicacion: number;
                        /** @enum {string} */
                        momento?: "antes" | "despues";
                        referencia: number;
                    }[];
                    /** @enum {string} */
                    tipo: "calibracion" | "verificacion" | "ajuste";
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
                        dudosas: number;
                        id: number;
                        /** @enum {string|null} */
                        resultado: "conforme" | "no_conforme" | "indeterminado" | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInstrumentosByIdActuacionesByActuacionAnular: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                actuacion: number;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo: string;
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
    postInstrumentosByIdEstado: {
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
                    estado: "en_uso" | "fuera_servicio" | "retirado";
                    motivo: string;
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
    getInstrumentosByIdEstudios: {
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
                        /** @enum {string|null} */
                        decision: "sirve" | "con_limites" | "no_sirve" | null;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado" | "anulado";
                        fecha: string;
                        id: number;
                        /** @enum {string} */
                        tipo: "repetir" | "sesgo" | "estabilidad";
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInstrumentosByIdEstudios: {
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
                    diseno: string;
                    fecha: string;
                    personas?: string[];
                    piezas?: number;
                    referencia?: number | null;
                    repeticiones: number;
                    supuestos?: string;
                    /** @enum {string} */
                    tipo: "repetir" | "sesgo" | "estabilidad";
                    titulo: string;
                    tolerancia?: number | null;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getInstrumentosByIdEstudiosByEstudio: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                estudio: number;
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
                        cerrado: string | null;
                        cerrado_por: string | null;
                        conclusion: string;
                        /** @enum {string|null} */
                        decision: "sirve" | "con_limites" | "no_sirve" | null;
                        diseno: string;
                        estabilidad: {
                            pocos: boolean;
                            principal: {
                                centro: number;
                                puntos: {
                                    apartado: boolean;
                                    lic: number;
                                    lsc: number;
                                    numero: number;
                                    senales: ("fuera" | "nueve" | "seis" | "dos_de_tres" | "cuatro_de_cinco")[];
                                    valor: number;
                                }[];
                            };
                            variacion: {
                                centro: number;
                                puntos: {
                                    apartado: boolean;
                                    lic: number;
                                    lsc: number;
                                    numero: number;
                                    senales: ("fuera" | "nueve" | "seis" | "dos_de_tres" | "cuatro_de_cinco")[];
                                    valor: number;
                                }[];
                            };
                            /** @enum {string} */
                            veredicto: "bien" | "depende" | "mal";
                        } | null;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado" | "anulado";
                        fecha: string;
                        id: number;
                        instrumento: string;
                        instrumento_id: number;
                        medidas: {
                            fecha: string | null;
                            persona: number;
                            pieza: number;
                            repeticion: number;
                            valor: number;
                        }[];
                        personas: string[];
                        piezas: number;
                        puede: boolean;
                        referencia: number | null;
                        repeticiones: number;
                        repetir: {
                            categorias: number;
                            conjunta: number;
                            interaccion: number;
                            p_interaccion: number;
                            piezas: number;
                            pocos: boolean;
                            repetibilidad: number;
                            reproducibilidad: number;
                            sobre_tolerancia: number | null;
                            sobre_total: number;
                            total: number;
                            /** @enum {string} */
                            veredicto: "bien" | "depende" | "mal";
                        } | null;
                        sesgo: {
                            desde: number;
                            desviacion: number;
                            hasta: number;
                            media: number;
                            p: number;
                            pocos: boolean;
                            sesgo: number;
                            t: number | null;
                            /** @enum {string} */
                            veredicto: "bien" | "depende" | "mal";
                        } | null;
                        supuestos: string;
                        /** @enum {string} */
                        tipo: "repetir" | "sesgo" | "estabilidad";
                        titulo: string;
                        tolerancia: number | null;
                        unidad: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInstrumentosByIdEstudiosByEstudioEstado: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                estudio: number;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    accion: "cerrar" | "anular";
                    conclusion: string;
                    /** @enum {string|null} */
                    decision?: "sirve" | "con_limites" | "no_sirve" | null;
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
    putInstrumentosByIdEstudiosByEstudioMedidas: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                estudio: number;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    medidas: {
                        fecha?: string | null;
                        persona: number;
                        pieza: number;
                        repeticion: number;
                        valor: number;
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
    putInstrumentosByIdImpactosByImpacto: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                impacto: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    evaluacion: "vale" | "repetir" | "no_vale";
                    nota: string;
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
    getIntegraciones: {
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
                        conector: string;
                        configuracion: {
                            [key: string]: unknown;
                        };
                        creada: string;
                        creada_por: string | null;
                        cuenta: string;
                        cuenta_id: number;
                        errores: number;
                        estado: components["schemas"]["EstadoIntegracion"];
                        estado_desde: string;
                        eventos: number;
                        id: number;
                        nombre: string;
                        nombre_conector: string;
                        ultimo_evento: string | null;
                        version: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postIntegraciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    conector: string;
                    configuracion?: {
                        [key: string]: unknown;
                    };
                    cuenta_id: number;
                    nombre: string;
                };
            };
        };
        responses: {
            /** @description Activada */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        id: number;
                        permisos_de_mas: string[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postIntegracionesByIdEstado: {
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
                    estado: components["schemas"]["EstadoIntegracion"];
                    motivo?: string;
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
                        estado: components["schemas"]["EstadoIntegracion"];
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIntegracionesByIdEventos: {
        parameters: {
            query?: {
                estado?: "pendiente" | "hecho" | "sin_efecto" | "error";
            };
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
                        clave: string;
                        correlacion: string;
                        datos: {
                            [key: string]: unknown;
                        };
                        error: string;
                        estado: components["schemas"]["EstadoEventoIntegracion"];
                        id: number;
                        intentos: number;
                        recibido: string;
                        resultado: string;
                        tipo: string;
                        ultimo_intento: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getIntegracionesCatalogo: {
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
                        /** @enum {string} */
                        canal: "api" | "eventos" | "ficheros";
                        /** @enum {string} */
                        clave: "sensores";
                        configuracion: components["schemas"]["CampoConector"][];
                        descripcion: string;
                        eventos: {
                            datos: components["schemas"]["CampoConector"][];
                            nombre: string;
                            tipo: string;
                        }[];
                        nombre: string;
                        permisos: string[];
                        version: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postIntegracionesEventos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    clave: string;
                    datos?: {
                        [key: string]: unknown;
                    };
                    tipo: string;
                };
            };
        };
        responses: {
            /** @description Ya se había recibido */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RespuestaEvento"];
                };
            };
            /** @description Hecho o apuntado sin efecto */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RespuestaEvento"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getInventarios: {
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
                        alcance: string;
                        cerrado: string | null;
                        cerrado_por: string | null;
                        creado: string;
                        creado_por: string | null;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado";
                        id: number;
                        justificacion: string;
                        nombre: string;
                        recuento: {
                            localizadas: number;
                            no_localizadas: number;
                            no_previstas: number;
                            otro_sitio: number;
                            pendientes: number;
                            por_resolver: number;
                            previstas: number;
                        };
                        ubicacion_id: number | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInventarios: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    clase_id?: number | null;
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
    getInventariosById: {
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
                        alcance: string;
                        cerrado: string | null;
                        cerrado_por: string | null;
                        creado: string;
                        creado_por: string | null;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado";
                        id: number;
                        justificacion: string;
                        lineas: {
                            activo_id: number;
                            codigo: string;
                            comprobada: string | null;
                            comprobada_por: string | null;
                            /** @enum {string} */
                            condicion: "" | "bien" | "danada" | "no_funciona";
                            de_baja: boolean;
                            esperada: string;
                            id: number;
                            nombre: string;
                            nota: string;
                            /** @description Estaba en la lista al empezar */
                            prevista: boolean;
                            /** @enum {string|null} */
                            resolucion: "traslado" | "investigar" | "baja" | "correcta" | null;
                            resolucion_nota: string;
                            resuelta_por: string | null;
                            /** @enum {string|null} */
                            resultado: "localizada" | "otro_sitio" | "no_localizada" | null;
                            vista: string;
                            vista_id: number | null;
                        }[];
                        nombre: string;
                        recuento: {
                            localizadas: number;
                            no_localizadas: number;
                            no_previstas: number;
                            otro_sitio: number;
                            pendientes: number;
                            por_resolver: number;
                            previstas: number;
                        };
                        ubicacion_id: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInventariosByIdCerrar: {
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
                    /** @description Hace falta si quedan máquinas sin mirar */
                    justificacion?: string;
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
    postInventariosByIdComprobar: {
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
                    /** @description El código o la dirección de su etiqueta QR */
                    codigo: string;
                    /** @enum {string} */
                    condicion?: "" | "bien" | "danada" | "no_funciona";
                    no_esta?: boolean;
                    nota?: string;
                    /** @description Dónde se ha visto; sin ella, en su sitio */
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
                    "application/json": {
                        codigo: string;
                        de_baja: boolean;
                        nombre: string;
                        prevista: boolean;
                        /** @enum {string} */
                        resultado: "localizada" | "otro_sitio" | "no_localizada";
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInventariosByIdLineasByLineaResolver: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                linea: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    nota?: string;
                    /** @enum {string} */
                    que: "traslado" | "investigar" | "baja" | "correcta";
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
    postInventariosByIdReabrir: {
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
                    motivo: string;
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
    getInvitaciones: {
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
                        caduca: string;
                        creada_por: string;
                        creada_por_id: number;
                        creado: string;
                        email: string;
                        /** @enum {string} */
                        estado: "pendiente" | "aceptada" | "revocada" | "caducada";
                        hasta: string | null;
                        id: number;
                        rol: components["schemas"]["Rol"];
                        tipologia: string;
                        usada: string | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInvitaciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Días que vale la invitación (7 por defecto) */
                    dias?: number;
                    email: string;
                    /** @description Fin del acceso (obligatorio para el personal externo) */
                    hasta?: string | null;
                    responsable_id?: number | null;
                    rol: components["schemas"]["Rol"];
                    tipologia?: string;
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
                    "application/json": {
                        caduca: string;
                        codigo: string;
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postInvitacionesByIdRevocar: {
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
    postInvitacionesAceptar: {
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
                    nombre?: string;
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
    postInvitacionesConsultar: {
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
                        caduca: string;
                        email: string;
                        organizacion: string;
                        tiene_cuenta: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getMaestrosByLista: {
        parameters: {
            query?: {
                /** @description Con 1, también los archivados. */
                archivados?: string;
                /** @description Con un idioma (en, fr…), el nombre en ese idioma si lo tiene. Sin él, el idioma que ha elegido la persona en sus preferencias. El código no cambia. */
                idioma?: string;
            };
            header?: never;
            path: {
                lista: components["schemas"]["ListaMaestra"];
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
                            /** @description Solo en las unidades. valor en la base = valor × factor + desplazamiento. */
                            conversion: {
                                desplazamiento: number;
                                dimension: string;
                                factor: number | null;
                            } | null;
                            detalle: string | null;
                            estado: components["schemas"]["EstadoMaestro"];
                            /** @description Cuántos códigos de otros sistemas le corresponden. */
                            externos: number;
                            /** @description La organización de la que es el código propio, o null si es del catálogo común. */
                            local: string | null;
                            nombre: string;
                            numero: number | null;
                            propuesto_por: string | null;
                            puede_cambiar: boolean;
                            /** @description Consolidado con otro, el código que se usa en su lugar. */
                            sustituido_por: string | null;
                            traducciones: {
                                [key: string]: string;
                            };
                            usos: number;
                        }[];
                        nombre: string;
                        /** @description Nombre del número de más de cada fila (cada cuántos meses), o null */
                        numero: string | null;
                        /** @description Puede añadir códigos propios de su organización. */
                        puede_local: boolean;
                        puede_proponer: boolean;
                        /** @description Los códigos nuevos del catálogo común los valida otra persona. */
                        validar: boolean;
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
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    codigo: string;
                    detalle?: string;
                    /** @description Código propio de la organización (solo lo ven ella y las de debajo). */
                    local?: boolean;
                    nombre: string;
                    numero?: number | null;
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
                        estado: components["schemas"]["EstadoMaestro"];
                        ok: boolean;
                    };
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
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo?: boolean;
                    detalle?: string;
                    nombre: string;
                    numero?: number | null;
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
                lista: components["schemas"]["ListaMaestra"];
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
    postMaestrosByListaByCodigoConsolidar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description El código que se usa en su lugar. */
                    en: string;
                    motivo: string;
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
    postMaestrosByListaByCodigoEstado: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    estado: components["schemas"]["EstadoMaestro"];
                    motivo?: string;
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
    getMaestrosByListaByCodigoExternos: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                lista: components["schemas"]["ListaMaestra"];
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
                        autor: string | null;
                        codigo_externo: string;
                        creado: string;
                        sistema: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postMaestrosByListaByCodigoExternos: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    codigo_externo: string;
                    sistema: string;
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
    deleteMaestrosByListaByCodigoExternosBySistema: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                lista: components["schemas"]["ListaMaestra"];
                sistema: string;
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
    postMaestrosByListaByCodigoRenombre: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo: string;
                    nombre: string;
                };
            };
        };
        responses: {
            /** @description Propuesto */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putMaestrosByListaByCodigoTraduccionesByIdioma: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
                idioma: string;
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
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
    getMaestrosByListaCorrespondencia: {
        parameters: {
            query: {
                codigo: string;
                sistema: string;
            };
            header?: never;
            path: {
                lista: components["schemas"]["ListaMaestra"];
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
                        codigo: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getMaestrosByListaDuplicados: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lista: components["schemas"]["ListaMaestra"];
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
                        a: {
                            codigo: string;
                            estado: components["schemas"]["EstadoMaestro"];
                            local: string | null;
                            nombre: string;
                            usos: number;
                        };
                        b: {
                            codigo: string;
                            estado: components["schemas"]["EstadoMaestro"];
                            local: string | null;
                            nombre: string;
                            usos: number;
                        };
                        motivo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postMaestrosByListaImportar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    filas: {
                        [key: string]: unknown;
                    }[];
                    local?: boolean;
                    validar?: boolean;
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
                        avisos: {
                            aviso: string;
                            fila: number;
                        }[];
                        creadas: number;
                        errores: {
                            error: string;
                            fila: number;
                        }[];
                        estado: components["schemas"]["EstadoMaestro"];
                        total: number;
                        validas: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getMaestrosByListaRenombres: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lista: components["schemas"]["ListaMaestra"];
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
                        codigo: string;
                        id: number;
                        motivo: string;
                        nombre_antes: string;
                        nombre_nuevo: string;
                        propuesto: string;
                        propuesto_por: string | null;
                        /** @description Si quien pregunta puede aceptarla o rechazarla (puede cambiar el código y no la propuso). */
                        puede_aceptar: boolean;
                        /** @description Si quien pregunta la propuso y puede retirarla. */
                        puede_retirar: boolean;
                        /** @description Cuántas veces se usa el código. */
                        usos: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postMaestrosByListaRenombresByIdResolver: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                lista: components["schemas"]["ListaMaestra"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    decision: "aceptar" | "rechazar" | "retirar";
                    motivo?: string;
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
    putMaestrosUnidadesByCodigoConversion: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                codigo: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    desplazamiento?: number | null;
                    dimension: string;
                    factor?: number | null;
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
    getMaestrosUnidadesConversion: {
        parameters: {
            query: {
                /** @description Código o símbolo de la unidad. */
                desde: string;
                hasta: string;
                valor: string;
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
                        desde: string;
                        hasta: string;
                        resultado: number;
                        valor: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postMasivas: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    ids: number[];
                    motivo?: string;
                    operacion: components["schemas"]["OperacionMasiva"];
                    simular?: boolean;
                    /** @description Lo que pide la operación (criticidad o ubicacion_id). */
                    valores?: {
                        /** @enum {string} */
                        criticidad?: "A" | "B" | "C";
                        ubicacion_id?: number;
                    };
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
                        filas: {
                            antes: string | null;
                            despues: string | null;
                            id: number;
                            mensaje: string;
                            nombre: string | null;
                            /** @enum {string} */
                            resultado: "cambia" | "sin_cambio" | "error" | "fuera_de_ambito" | "hecho";
                        }[];
                        operacion: components["schemas"]["OperacionMasiva"];
                        resumen: {
                            cambian: number;
                            errores: number;
                            fuera: number;
                            sin_cambio: number;
                            total: number;
                        };
                        simulada: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getModelos: {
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
                        clase: string;
                        clase_id: number;
                        fabricante: string;
                        id: number;
                        /** @description Cuántas máquinas de las que ve la persona son de este modelo */
                        maquinas: number;
                        masa_kg: number | null;
                        nombre: string;
                        notas: string;
                        potencia_kw: number | null;
                        presion_bar: number | null;
                        recorrido_x_mm: number | null;
                        recorrido_y_mm: number | null;
                        recorrido_z_mm: number | null;
                        tension_v: number | null;
                        valor_reposicion: number | null;
                        velocidad_max_rpm: number | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postModelos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ModeloEntrada"];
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
    getModelosById: {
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
                        /** @enum {integer} */
                        activo: 0 | 1;
                        clase: string;
                        clase_id: number;
                        fabricante: string;
                        id: number;
                        /** @description Cuántas máquinas de las que ve la persona son de este modelo */
                        maquinas: number;
                        masa_kg: number | null;
                        nombre: string;
                        notas: string;
                        /** @description null si la persona no puede ver el preventivo */
                        planes: {
                            antelacion_dias: number;
                            cada_horas: number | null;
                            especialidad: string;
                            evita: string;
                            /** @enum {integer} */
                            fija: 0 | 1;
                            /** @enum {string} */
                            frecuencia_tipo: "dias" | "meses" | "horas";
                            frecuencia_valor: number;
                            gama: string | null;
                            gama_id: number | null;
                            id: number;
                            instrucciones: string;
                            margen_dias: number;
                            /** @enum {string} */
                            origen: "" | "fabricante" | "norma" | "experiencia" | "analisis" | "contrato";
                            /** @description Sube cada vez que cambia */
                            revision: number;
                            titulo: string;
                        }[] | null;
                        potencia_kw: number | null;
                        presion_bar: number | null;
                        recorrido_x_mm: number | null;
                        recorrido_y_mm: number | null;
                        recorrido_z_mm: number | null;
                        /** @description null si la persona no puede ver el almacén */
                        repuestos: {
                            cantidad: number;
                            codigo: string;
                            descripcion: string;
                            repuesto_id: number;
                            unidad: string;
                        }[] | null;
                        tension_v: number | null;
                        valor_reposicion: number | null;
                        velocidad_max_rpm: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putModelosById: {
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
                "application/json": components["schemas"]["ModeloEntrada"];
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
    deleteModelosById: {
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
    getModelosByIdMaquinas: {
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
                        codigo: string;
                        id: number;
                        nombre: string;
                        planes: {
                            /** @description Qué cambiaría si se pone la plantilla */
                            cambios: string;
                            /** @description Ya tiene un cambio por aprobar, o aprobado para otro día */
                            esperando: boolean;
                            /**
                             * @description cambiada: la plantilla ha cambiado desde que se puso. propia: se cambió en la máquina
                             * @enum {string}
                             */
                            estado: "falta" | "igual" | "cambiada" | "propia";
                            plan_id: number | null;
                            plantilla_id: number;
                            titulo: string;
                        }[];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postModelosByIdMaquinas: {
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
                    aplicar: {
                        activo_id: number;
                        plantilla_id: number;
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
                        cambiados: number;
                        creados: number;
                        /** @description No valen hasta que los apruebe otra persona */
                        por_aprobar: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getNoConformidades: {
        parameters: {
            query?: {
                activo_id?: number;
                orden_id?: number;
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
                    "application/json": components["schemas"]["NoConformidad"][];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postNoConformidades: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    contencion?: string;
                    descripcion: string;
                    detectada: string;
                    evidencia?: string;
                    instrumento_id?: number | null;
                    orden_id?: number | null;
                    /** @enum {string} */
                    origen: "trabajo" | "recepcion" | "proveedor" | "medicion" | "auditoria" | "cliente" | "otro";
                    proveedor_id?: number | null;
                    requisito: string;
                    titulo: string;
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
    getNoConformidadesById: {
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
                    "application/json": components["schemas"]["NoConformidad"] & {
                        acciones: {
                            criterio: string;
                            descripcion: string;
                            /** @enum {string} */
                            eficacia: "" | "eficaz" | "no_eficaz";
                            /** @enum {string} */
                            estado: "pendiente" | "en_curso" | "hecha" | "descartada";
                            fecha_limite: string | null;
                            fecha_original: string | null;
                            id: number;
                            prorroga_motivo: string;
                            responsable: string | null;
                            responsable_id: number | null;
                            titulo: string;
                        }[];
                        alcance: string;
                        analisis: string | null;
                        analisis_id: number | null;
                        cambios: {
                            creado: string;
                            detalle: string;
                            /** @enum {string} */
                            que: "creada" | "cambiada" | "cerrada" | "reabierta" | "duplicada";
                            usuario: string | null;
                        }[];
                        contencion: string;
                        descripcion: string;
                        /** @enum {string|null} */
                        disposicion: "correccion" | "retrabajo" | "devolucion" | "desecho" | "concesion" | null;
                        disposicion_detalle: string;
                        duplicada_de: number | null;
                        evidencia: string;
                        /** @description Lo que falta para cerrarla */
                        falta: string[];
                        instrumento: string | null;
                        instrumento_id: number | null;
                        /** @enum {integer|null} */
                        necesita_accion: 0 | 1 | null;
                        necesita_motivo: string;
                        orden_id: number | null;
                        proveedor: string | null;
                        proveedor_id: number | null;
                        puede_cambiar: boolean;
                        requisito: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putNoConformidadesById: {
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
                    alcance?: string;
                    analisis_id?: number | null;
                    contencion?: string;
                    descripcion: string;
                    /** @enum {string|null} */
                    disposicion?: "correccion" | "retrabajo" | "devolucion" | "desecho" | "concesion" | null;
                    disposicion_detalle?: string;
                    evidencia?: string;
                    fecha_objetivo?: string | null;
                    /** @enum {string|null} */
                    gravedad?: "menor" | "mayor" | "critica" | null;
                    necesita_accion?: boolean | null;
                    necesita_motivo?: string;
                    requisito: string;
                    responsable_id?: number | null;
                    titulo: string;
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
    postNoConformidadesByIdEstado: {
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
                    duplicada_de?: number | null;
                    /** @enum {string} */
                    estado: "abierta" | "cerrada" | "duplicada";
                    texto?: string;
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
    getNotificaciones: {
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
                        lista: {
                            creada: string;
                            enlace: string;
                            id: number;
                            leida: string | null;
                            texto: string;
                            tipo: string;
                        }[];
                        sin_leer: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deleteNotificacionesById: {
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
    postNotificacionesByIdNoLeida: {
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
    postNotificacionesLeidas: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    ids?: number[];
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
    getObservabilidad: {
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
                        alertas: {
                            avisados: number;
                            creada: string;
                            id: number;
                            metrica: string;
                            /** @enum {string} */
                            nivel: "aviso" | "critico" | "prueba";
                            texto: string;
                            umbral: number | null;
                            valor: number | null;
                        }[];
                        grupos: {
                            errores: number;
                            grupo: string;
                            latencia: number;
                            ms_max: number;
                            peticiones: number;
                            rechazadas: number;
                        }[];
                        horas: {
                            errores: number;
                            hora: string;
                            latencia: number;
                            lentas: number;
                            peticiones: number;
                            rechazadas: number;
                        }[];
                        metricas: {
                            activo: boolean;
                            aviso: number;
                            critico: number;
                            explicacion: string;
                            /** @enum {string} */
                            metrica: "disponibilidad" | "errores" | "latencia" | "lentas" | "base_datos" | "tareas" | "integraciones" | "copias" | "credenciales";
                            /** @enum {string} */
                            nivel: "bien" | "aviso" | "critico" | "sin_datos";
                            nombre: string;
                            responsable: string | null;
                            responsable_id: number | null;
                            /** @enum {string} */
                            sentido: "mayor_peor" | "menor_peor";
                            unidad: string;
                            valor: number | null;
                        }[];
                        puede_ajustar: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postObservabilidadPrueba: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    metrica?: "disponibilidad" | "errores" | "latencia" | "lentas" | "base_datos" | "tareas" | "integraciones" | "copias" | "credenciales";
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
                        avisados: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postObservabilidadUmbralesByMetrica: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                metrica: "disponibilidad" | "errores" | "latencia" | "lentas" | "base_datos" | "tareas" | "integraciones" | "copias" | "credenciales";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo?: boolean;
                    aviso: number;
                    critico: number;
                    responsable_id?: number | null;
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
                        activo: boolean;
                        aviso: number;
                        critico: number;
                        /** @enum {string} */
                        metrica: "disponibilidad" | "errores" | "latencia" | "lentas" | "base_datos" | "tareas" | "integraciones" | "copias" | "credenciales";
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOee: {
        parameters: {
            query?: {
                desde?: string;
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
                        desde: string;
                        hasta: string;
                        maquinas: {
                            activo_id: number;
                            calidad: number | null;
                            ciclo_ideal_s: number | null;
                            codigo: string;
                            disponibilidad: number | null;
                            minutos_parada: number;
                            minutos_planificados: number;
                            nombre: string;
                            oee: number | null;
                            piezas: number;
                            piezas_buenas: number;
                            registros: number;
                            rendimiento: number | null;
                        }[];
                        planta: {
                            calidad: number | null;
                            disponibilidad: number | null;
                            oee: number | null;
                            rendimiento: number | null;
                        };
                        por_dia: {
                            calidad: number | null;
                            disponibilidad: number | null;
                            fecha: string;
                            oee: number | null;
                            rendimiento: number | null;
                        }[];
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
                asignado_id?: number;
                /** @description Con «hasta», solo las que no se terminaron antes de esta fecha */
                desde?: string;
                estado?: "aviso" | "pendiente" | "asignada" | "en_curso" | "en_espera" | "terminada" | "cerrada" | "cancelada" | "abiertas";
                /** @description Solo las creadas hasta esta fecha */
                hasta?: string;
                /** @description Solo las mías */
                mias?: "1";
                /** @description Texto en el título o la descripción */
                q?: string;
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
                    alarma?: string;
                    asignado_id?: number;
                    avisado_por?: number | null;
                    /** @enum {string} */
                    canal?: "" | "telefono" | "de_palabra" | "correo";
                    descripcion?: string;
                    /** @description Desde qué día pasa, si se sabe */
                    detectada?: string | null;
                    especialidad?: string;
                    /**
                     * @description Cómo ve la máquina quien avisa
                     * @enum {string}
                     */
                    estado_observado?: "" | "parada" | "fallos" | "a_ratos" | "bien" | "no_se";
                    /** Format: date */
                    fecha_programada?: string;
                    gama_id?: number;
                    horas_estimadas?: number;
                    impacto?: ("seguridad" | "ambiente" | "produccion" | "calidad" | "servicio" | "energia")[];
                    /** @description La máquina no puede trabajar: la avería es urgente y la máquina pasa a «parada» */
                    maquina_parada?: boolean;
                    maquinas?: number[];
                    /**
                     * @description UNE-EN 13306:2018: correctivo inmediato o diferido; preventivo sistemático, condicional o predictivo
                     * @enum {string}
                     */
                    modalidad?: "inmediato" | "diferido" | "sistematico" | "condicional" | "predictivo" | "";
                    /** @enum {string} */
                    permiso?: "" | "caliente" | "altura" | "confinado" | "electrico";
                    prioridad?: number;
                    quien?: string;
                    /** @description Hay peligro para alguien o para el medio ambiente. La avería entra como urgente */
                    riesgo?: boolean;
                    sintomas?: string[];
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
                        ayudantes: {
                            id: number;
                            nombre: string;
                        }[];
                        cobertura: components["schemas"]["OrdenCobertura"];
                        historial: {
                            a: string;
                            comentario: string;
                            creado: string;
                            de: string | null;
                            usuario: string | null;
                            usuario_id: number | null;
                        }[];
                        materiales: {
                            almacen: string;
                            almacen_id: number;
                            cantidad: number;
                            codigo: string;
                            coste: number;
                            descripcion: string;
                            lote: string | null;
                            lote_id: number | null;
                            repuesto_id: number;
                            unidad: string;
                        }[];
                        partes: {
                            comentario: string;
                            fecha: string;
                            horas: number;
                            id: number;
                            usuario: string;
                            usuario_id: number;
                        }[];
                        /** @description Hay que confirmar la consignación y los EPI antes de empezar */
                        pide_seguridad: boolean;
                        reservas: {
                            cantidad: number;
                            codigo: string;
                            descripcion: string;
                            repuesto_id: number;
                            sacada: number;
                            unidad: string;
                        }[];
                        seguridad: {
                            confirmada_por: string | null;
                            confirmada_por_id: number | null;
                            consignacion: string;
                            epis: string;
                            permiso_autorizado_por: string | null;
                            permiso_autorizado_por_id: number | null;
                            riesgos: {
                                codigo: string;
                                nombre: string;
                            }[];
                        };
                        tareas: {
                            comentario: string;
                            hecho: string | null;
                            id: number;
                            maximo: number | null;
                            minimo: number | null;
                            posicion: number;
                            /** @enum {string} */
                            resultado: "" | "ok" | "mal" | "na";
                            texto: string;
                            /** @enum {string} */
                            tipo: "check" | "medida";
                            unidad: string;
                            usuario: string | null;
                            usuario_id: number | null;
                            valor: number | null;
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
                    area?: string;
                    asignado_id?: number;
                    causa?: string;
                    /** @description Obligatorio al rechazar y al cancelar */
                    comentario?: string;
                    /** @description La pieza montada que se ha quitado, si se ha sustituido */
                    componente_id?: number;
                    /** @description Se ha puesto otra igual en su sitio (por defecto, sí) */
                    componente_nuevo?: boolean;
                    coste_externo?: number;
                    /** @description Otros materiales, no sacados del almacén (los repuestos del almacén se suman solos) */
                    coste_materiales?: number;
                    deteccion?: string;
                    elemento_id?: number;
                    horas_parada?: number;
                    horas_trabajo?: number;
                    mecanismo?: string;
                    modo?: string;
                    /**
                     * @description Obligatorio al pausar
                     * @enum {string}
                     */
                    motivo_espera?: "material" | "produccion" | "personal" | "proveedor" | "autorizacion" | "seguridad" | "otro";
                    /** @enum {string} */
                    motivo_rechazo?: "no_es_averia" | "falsa_alarma" | "aclarado" | "no_se_hace" | "error" | "otra_area";
                    persona_id?: number;
                    proveedor_id?: number;
                    /** @enum {string} */
                    resultado_inspeccion?: "favorable" | "condicionada" | "desfavorable";
                    /** @description Confirmo la consignación y los EPI */
                    seguridad?: boolean;
                    /** @description Qué se hizo con la pieza. Obligatorio en una avería */
                    tipo_reparacion?: string;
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
    postOrdenesByIdAprobarGasto: {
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
                        /** @description Si con esta aprobación el gasto queda aprobado */
                        aprobado: boolean;
                        /** @description Aprobaciones de otras personas que faltan */
                        faltan: number;
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrdenesByIdAyudantes: {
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
                    usuarios: number[];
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
    putOrdenesByIdCobertura: {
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
                    alcance: "total" | "parcial" | "no";
                    cobertura_id?: number | null;
                    motivo?: string;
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
    postOrdenesByIdComprobacion: {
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
                    funciona: boolean;
                    texto?: string;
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
                        nueva: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrdenesByIdContinuacion: {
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
                    motivo: string;
                    titulo?: string;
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
    getOrdenesByIdConversacion: {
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
                        /** @description Desde cuándo pasa, si se sabe */
                        detectada: string | null;
                        /** @description La orden a la que se unió por repetida */
                        duplicada_de: number | null;
                        /** @description Desde cuándo se espera a quien avisó */
                        espera_respuesta: string | null;
                        /** @enum {string} */
                        estado_observado: "" | "parada" | "fallos" | "a_ratos" | "bien" | "no_se";
                        mensajes: {
                            creado: string;
                            id: number;
                            texto: string;
                            /** @enum {string} */
                            tipo: "mensaje" | "pregunta" | "nota";
                            usuario: string | null;
                            usuario_id: number | null;
                        }[];
                        puede_anotar: boolean;
                        puede_preguntar: boolean;
                        unidas: {
                            id: number;
                            titulo: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrdenesByIdDeshacer: {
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
    putOrdenesByIdExternalizacion: {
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
                    ejecucion: "interna" | "externa" | "mixta";
                    motivo_externalizacion?: string | null;
                    presupuesto_externo?: number | null;
                    proveedor_id?: number | null;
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
                    lote_id?: number | null;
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
    postOrdenesByIdMensajes: {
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
                    texto: string;
                    /** @enum {string} */
                    tipo?: "mensaje" | "pregunta" | "nota";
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
    postOrdenesByIdOfertas: {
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
                    limite?: string | null;
                    pide: string;
                    proveedores: number[];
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
    putOrdenesByIdOfertasByOferta: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                oferta: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    excluye?: string;
                    garantia_meses?: number | null;
                    importe?: number;
                    no_llega?: boolean;
                    plazo_dias?: number | null;
                    referencia?: string;
                    valida_hasta?: string | null;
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
    postOrdenesByIdOfertasByOfertaElegir: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                oferta: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo?: string;
                    motivo_externalizacion?: string;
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
    postOrdenesByIdPartes: {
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
                    horas: number;
                    usuario_id?: number;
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
    deleteOrdenesByIdPartesByParte: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                parte: number;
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
    postOrdenesByIdPermiso: {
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
    putOrdenesByIdPlanificacion: {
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
                    asignado_id?: number | null;
                    fecha_programada?: string | null;
                    horas_estimadas?: number | null;
                    /** @enum {string} */
                    permiso?: "" | "caliente" | "altura" | "confinado" | "electrico";
                    prioridad?: number;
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
    getOrdenesByIdPrioridad: {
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
                        cambios: {
                            a: number;
                            creado: string;
                            de: number;
                            id: number;
                            motivo: string;
                            usuario: string | null;
                        }[];
                        /** @description De 1 (muy grave) a 4 (leve). Vacío si nadie la ha evaluado */
                        gravedad: number | null;
                        matriz: number[][];
                        plazos: {
                            cumplido: string | null;
                            /** @enum {string} */
                            hito: "revisar" | "empezar" | "resolver";
                            id: number;
                            prioridad: number;
                            /** @description Cuándo dejó de valer por un cambio de prioridad */
                            sustituido: string | null;
                            /** @enum {integer} */
                            tarde: 0 | 1;
                            vence: string;
                        }[];
                        /** @description De 1 (ya) a 4 (cuando se pueda). Vacío si nadie la ha evaluado */
                        urgencia: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrdenesByIdPrioridad: {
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
                    gravedad?: number | null;
                    motivo?: string;
                    prioridad: number;
                    riesgo?: boolean;
                    urgencia?: number | null;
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
    getOrdenesByIdQueSeNota: {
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
                        alarma: string;
                        apuntado_por: string | null;
                        /** @enum {string} */
                        canal: "" | "telefono" | "de_palabra" | "correo";
                        impacto: ("seguridad" | "ambiente" | "produccion" | "calidad" | "servicio" | "energia")[];
                        maquinas: {
                            codigo: string;
                            id: number;
                            nombre: string;
                        }[];
                        puede_cambiar: boolean;
                        quien: string;
                        sintomas: {
                            codigo: string;
                            /** @enum {string} */
                            de: "aviso" | "taller";
                            nombre: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrdenesByIdQueSeNota: {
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
                    alarma: string;
                    impacto: ("seguridad" | "ambiente" | "produccion" | "calidad" | "servicio" | "energia")[];
                    maquinas: number[];
                    sintomas: string[];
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
    postOrdenesByIdRechazarGasto: {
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
                    motivo: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrdenesByIdRecibir: {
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
    postOrdenesByIdReclamaciones: {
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
                    detalle: string;
                    enviada: string;
                    importe?: number | null;
                    /** @enum {string} */
                    pide: "reparacion" | "sustitucion" | "abono";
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
                    "application/json": components["schemas"]["Ok"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrdenesByIdReclamacionesByReclamacionPaso: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                reclamacion: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    a: "enviada" | "aceptada" | "parcial" | "rechazada" | "resuelta" | "retirada";
                    importe?: number | null;
                    texto?: string;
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
    postOrdenesByIdRecuperar: {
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
                    comentario: string;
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
    postOrdenesByIdReservas: {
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
                    cantidad: number;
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
    deleteOrdenesByIdReservasByRepuesto: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                repuesto: number;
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
    getOrdenesByIdRespuesta: {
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
                        comprobaciones: {
                            creado: string;
                            funciona: boolean;
                            id: number;
                            texto: string;
                            usuario: string | null;
                            usuario_id: number | null;
                            vale: boolean;
                        }[];
                        puede_comprobar: boolean;
                        puede_recibir: boolean;
                        puede_recuperar: boolean;
                        rechazo: {
                            area: string;
                            /** @enum {string} */
                            motivo: "no_es_averia" | "falsa_alarma" | "aclarado" | "no_se_hace" | "error" | "otra_area";
                            persona: string | null;
                            persona_id: number | null;
                            recibido: string | null;
                        } | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrdenesByIdSeguimiento: {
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
                        documentos: {
                            codigo: string;
                            id: number;
                            /** @description La revisión que valía al empezar */
                            numero: number;
                            titulo: string;
                            /** @description La que vale hoy */
                            vigente: number | null;
                        }[];
                        esperas: {
                            desde: string;
                            detalle: string;
                            hasta: string | null;
                            horas: number;
                            id: number;
                            /** @enum {string} */
                            motivo: "material" | "produccion" | "personal" | "proveedor" | "autorizacion" | "seguridad" | "otro";
                            usuario: string | null;
                        }[];
                        /** @description La orden de la que viene */
                        sigue_a: number | null;
                        siguen: {
                            /** @enum {string} */
                            estado: "aviso" | "pendiente" | "asignada" | "en_curso" | "en_espera" | "terminada" | "cerrada" | "cancelada";
                            id: number;
                            titulo: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrdenesByIdServicios: {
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
                        /** @description Null si no las puede ver */
                        ofertas: {
                            decidida: string | null;
                            decidida_por: string | null;
                            /** @enum {string} */
                            estado: "pedida" | "recibida" | "elegida" | "sustituida" | "no_recibida";
                            excluye: string;
                            garantia_meses: number | null;
                            id: number;
                            /** @description Sin IVA */
                            importe: number | null;
                            limite: string | null;
                            motivo: string;
                            pide: string;
                            plazo_dias: number | null;
                            proveedor: string;
                            proveedor_id: number;
                            recibida: string | null;
                            referencia: string;
                            valida_hasta: string | null;
                            version: number;
                        }[] | null;
                        reclamaciones: {
                            cerrada: string | null;
                            cobertura: string;
                            cobertura_id: number;
                            detalle: string;
                            enviada: string;
                            /** @enum {string} */
                            estado: "enviada" | "aceptada" | "parcial" | "rechazada" | "resuelta" | "retirada";
                            id: number;
                            importe: number | null;
                            importe_aceptado: number | null;
                            /** @enum {string} */
                            pide: "reparacion" | "sustitucion" | "abono";
                            proveedor: string;
                            referencia: string;
                            respondida: string | null;
                            respuesta: string;
                            resultado: string;
                        }[];
                        tiempos: null | {
                            avisado: string;
                            espera_horas: number;
                            espera_motivo: string;
                            llega: string | null;
                            llegada: components["schemas"]["TiempoProveedor"];
                            resuelve: string | null;
                            solucion: components["schemas"]["TiempoProveedor"];
                        };
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrdenesByIdTareasByTarea: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                tarea: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    comentario?: string;
                    /** @enum {string} */
                    resultado?: "" | "ok" | "mal" | "na";
                    valor?: number | null;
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
                        /** @constant */
                        ok: true;
                        /** @enum {string} */
                        resultado: "" | "ok" | "mal" | "na";
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrdenesByIdTiemposProveedor: {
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
                    avisado: string;
                    espera_horas?: number;
                    espera_motivo?: string;
                    llega?: string | null;
                    resuelve?: string | null;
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
    postOrdenesByIdUnir: {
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
                    orden_id: number;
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
    getOrdenesEnMaquinaByActivo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                activo: number;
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
                        creada: string;
                        /** @enum {string} */
                        estado: "aviso" | "pendiente" | "asignada" | "en_curso" | "en_espera" | "terminada" | "cerrada" | "cancelada";
                        id: number;
                        /** @enum {integer} */
                        maquina_parada: 0 | 1;
                        prioridad: number;
                        sintomas: string[];
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrdenesSintomasByActivo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                activo: number;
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
                        codigo: string;
                        grupo: string;
                        nombre: string;
                        veces: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrganizacionActiva: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    organizacion_id: number;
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
    getOrganizaciones: {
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
                        activos: number;
                        codigo: string;
                        copiado: string | null;
                        entorno: components["schemas"]["Entorno"];
                        estado: components["schemas"]["EstadoOrganizacion"];
                        estado_desde: string;
                        id: number;
                        nivel: string;
                        nombre: string;
                        notas: string;
                        origen_id: number | null;
                        padre_id: number | null;
                        /** @description Estados a los que puede pasar */
                        pasos: components["schemas"]["EstadoOrganizacion"][];
                        /** @description De esos pasos, los que piden un motivo */
                        pasos_con_motivo: components["schemas"]["EstadoOrganizacion"][];
                        personas: number;
                        responsable_id: number | null;
                        ruta: string;
                        /** @description Se manda al cambiar los datos para no pisar el cambio de otra persona */
                        version: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizaciones: {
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
                    nivel?: string;
                    nombre: string;
                    notas?: string;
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
    putOrganizacionesById: {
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
                    nivel?: string;
                    nombre: string;
                    notas?: string;
                    padre_id?: number | null;
                    responsable_id?: number | null;
                    version?: number;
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
                        ok: boolean;
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdAdministradores: {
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
                        email: string;
                        nombre: string;
                        permisos: components["schemas"]["Permiso"][];
                        usuario_id: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrganizacionesByIdAdministradores: {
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
                    administradores: {
                        permisos: components["schemas"]["Permiso"][];
                        usuario_id: number;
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
    getOrganizacionesByIdAuditoria: {
        parameters: {
            query?: {
                accion?: string;
                antes_de?: number;
                desde?: string;
                hasta?: string;
                limite?: number;
                /** @description Solo lo de una cosa, como «activo:12». */
                objeto?: string;
                resultado?: "ok" | "denegado" | "error";
                usuario_id?: number;
            };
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
                        accion: string;
                        actuando_por: string | null;
                        actuando_por_id: number | null;
                        /** @description Los campos que cambiaron, con lo de antes y lo de después. */
                        cambios: components["schemas"]["CambioAuditoria"][];
                        correlacion: string;
                        creado: string;
                        detalle: string;
                        entorno: components["schemas"]["Entorno"];
                        id: number;
                        /** @enum {string} */
                        iniciador: "persona" | "soporte" | "sistema" | "vista" | "tecnica";
                        modulo: string;
                        motivo: string;
                        objeto: string;
                        /** @enum {string} */
                        resultado: "ok" | "denegado" | "error";
                        usuario: string | null;
                        usuario_id: number | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdAuditoriaHistorial: {
        parameters: {
            query: {
                a?: number;
                b?: number;
                /** @description De qué es el historial, como «activo:12» o «usuario:4». */
                objeto: string;
            };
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
                        comparacion: {
                            campo: string;
                            distinto: boolean;
                            en_a: string | null;
                            en_b: string | null;
                            nombre: string;
                            oculto: boolean;
                        }[] | null;
                        objeto: string;
                        versiones: {
                            accion: string;
                            cambios: components["schemas"]["CambioAuditoria"][];
                            creado: string;
                            id: number;
                            motivo: string;
                            usuario: string | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdBloqueos: {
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
                    /** @enum {string|null} */
                    categoria?: "ordenes" | "auditoria" | "documentos" | "personas" | "medidas" | "almacen" | "costes" | null;
                    expediente?: string;
                    motivo: string;
                };
            };
        };
        responses: {
            /** @description Puesto */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdBloqueosByBidLevantar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                bid: number;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdCierre: {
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
                        cierre: {
                            accesos_revocados: string | null;
                            conservar_hasta: string;
                            exportacion_autorizada: string | null;
                            exportacion_autorizada_por: string | null;
                            exportacion_motivo: string;
                            exportado: string | null;
                            iniciado: string;
                            iniciado_por: string | null;
                            integraciones_paradas: string | null;
                            motivo: string;
                        } | null;
                        estado: components["schemas"]["EstadoOrganizacion"];
                        /** @description Lo que se conserva siempre, también al eliminarla. */
                        evidencia: {
                            auditoria: number;
                            documentos: number;
                        };
                        falta_para_eliminar: string[];
                        pasos: {
                            /** @enum {string} */
                            clave: "accesos" | "integraciones" | "exportacion" | "archivo" | "conservacion";
                            detalle: string;
                            falta: string;
                            hecho: boolean;
                            nombre: string;
                            obligatorio: boolean;
                        }[];
                        /** @description Si quien pregunta puede autorizar la exportación. */
                        puede_autorizar: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdCierre: {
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
                    dias_conservacion?: number;
                    motivo: string;
                };
            };
        };
        responses: {
            /** @description Empezado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        conservar_hasta: string;
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdCierreAutorizarExportacion: {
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
                    motivo: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdCierreExportacion: {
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
                        generada: string;
                        organizacion: {
                            codigo: string;
                            id: number;
                            nombre: string;
                        };
                        tablas: {
                            /** @description Falso si había más filas de las que caben (5.000 por tabla). */
                            completa: boolean;
                            filas: {
                                [key: string]: unknown;
                            }[];
                            tabla: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdCierrePararIntegraciones: {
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
                        ok: boolean;
                        paradas: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdCierreRevocarAccesos: {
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
                        ok: boolean;
                        revocados: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdConfiguracion: {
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
                        ajustes: {
                            /** @description Lo que se explica bajo el nombre (por ejemplo, qué significa el 0) */
                            ayuda: string | null;
                            /**
                             * @description Los técnicos solo se cambian desde la organización central
                             * @enum {string}
                             */
                            categoria: "tecnico" | "funcional" | "organizativo" | "operativo" | "presentacion";
                            clave: components["schemas"]["ClaveAjuste"];
                            heredado_de: string | null;
                            impuesto_por: string | null;
                            max: number | null;
                            min: number | null;
                            nombre: string;
                            obligatorio: boolean;
                            /** @description Los valores que se pueden elegir (las monedas de la tabla de monedas) */
                            opciones: {
                                nombre: string;
                                valor: string;
                            }[] | null;
                            propio: boolean;
                            /**
                             * @description Un cambio de riesgo alto pide motivo y puede necesitar aprobación
                             * @enum {string}
                             */
                            riesgo: "normal" | "alto";
                            /**
                             * @description Cómo se comprueba y cómo se pide en la pantalla
                             * @enum {string}
                             */
                            tipo: "moneda" | "entero" | "importe" | "si_no";
                            /** @description Días, o la moneda de la organización en los importes */
                            unidad: string | null;
                            valor: string;
                        }[];
                        /** @description Si los cambios de riesgo quedan pendientes hasta que los apruebe otra persona */
                        aprobar_cambios_de_riesgo: boolean;
                        modulos: {
                            activo: boolean;
                            heredado_de: string | null;
                            /** @description La organización de arriba que lo impone (aquí no se puede cambiar) */
                            impuesto_por: string | null;
                            modulo: components["schemas"]["Modulo"];
                            nombre: string;
                            /** @description Lo puesto se impone a las organizaciones de debajo */
                            obligatorio: boolean;
                            propio: boolean;
                            requiere: components["schemas"]["Modulo"][];
                        }[];
                        /** @description Número de la última versión de la configuración (0 si aún no hay ninguna) */
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrganizacionesByIdConfiguracion: {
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
                    ajustes?: {
                        [key: string]: string | number | null;
                    };
                    /**
                     * Format: date
                     * @description Fecha a partir de la cual se aplica (lo aplica la tarea programada)
                     */
                    efectivo_desde?: string | null;
                    modulos?: {
                        [key: string]: boolean | null;
                    };
                    /** @description Obligatorio en los cambios de riesgo y en los programados */
                    motivo?: string;
                    /** @description Módulo o clave de ajuste → si lo puesto aquí es obligatorio para las de debajo */
                    obligatorios?: {
                        [key: string]: boolean;
                    };
                    /** @description La versión que se tenía al abrir la configuración; si ha cambiado, 409 */
                    version_esperada?: number;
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
                    "application/json": components["schemas"]["ResultadoCambioConfiguracion"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdConfiguracionCambios: {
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
                        aplicado: string | null;
                        efectivo_desde: string | null;
                        /** @enum {string} */
                        estado: "pendiente" | "aprobado" | "aplicado" | "rechazado" | "anulado" | "fallido";
                        id: number;
                        motivo: string;
                        /** @description La nota de quien lo revisó, o por qué no se pudo aplicar */
                        nota: string;
                        /** @enum {string} */
                        origen: "cambio" | "restauracion" | "plantilla";
                        /** @description Lo pidió quien consulta (entonces lo anula, no lo aprueba) */
                        propio: boolean;
                        requiere_aprobacion: boolean;
                        /** @description Lo que cambia, antes → después */
                        resumen: string;
                        revisado: string | null;
                        revisor: string | null;
                        solicitado: string;
                        solicitante: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdConfiguracionCambiosByCambioAprobar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                cambio: number;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    nota?: string;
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
                        estado: "aprobado" | "aplicado";
                        /** @constant */
                        ok: true;
                        version: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdConfiguracionCambiosByCambioRechazar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                cambio: number;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo?: string;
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
                        estado: "rechazado" | "anulado";
                        /** @constant */
                        ok: true;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdConfiguracionPlantillas: {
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
                        autor: string | null;
                        creada: string;
                        /** @description La organización que la guardó */
                        de: string;
                        descripcion: string;
                        /** @description Cuántos módulos y ajustes trae */
                        elementos: number;
                        id: number;
                        nombre: string;
                        propia: boolean;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdConfiguracionPlantillas: {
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
                    descripcion?: string;
                    nombre: string;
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
    postOrganizacionesByIdConfiguracionPlantillasByPlantillaAplicar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                plantilla: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo?: string;
                    version_esperada?: number;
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
                    "application/json": components["schemas"]["ResultadoCambioConfiguracion"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdConfiguracionPlantillasByPlantillaArchivar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                plantilla: number;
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
    getOrganizacionesByIdConfiguracionPlantillasByPlantillaDiferencias: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                plantilla: number;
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
                        diferencias: components["schemas"]["DiferenciaConfiguracion"][];
                        omitidos: {
                            clave: string;
                            motivo: string;
                            nombre: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdConfiguracionVersiones: {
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
                        autor: string | null;
                        cambios: components["schemas"]["DiferenciaConfiguracion"][];
                        creada: string;
                        motivo: string;
                        numero: number;
                        /** @enum {string} */
                        origen: "cambio" | "restauracion" | "plantilla" | "programado" | "inicial";
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdConfiguracionVersionesByNumeroRestaurar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                numero: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo: string;
                    version_esperada?: number;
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
                    "application/json": components["schemas"]["ResultadoCambioConfiguracion"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdConfiguracionVersionesComparar: {
        parameters: {
            query: {
                desde: number;
                /** @description Sin ella, de cómo está ahora a la versión `desde` (lo que haría restaurarla) */
                hasta?: number;
            };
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
                        diferencias: components["schemas"]["DiferenciaConfiguracion"][];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdConsumo: {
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
                        /** @description Lo que hay ahora, contado en los datos. */
                        ahora: number;
                        ajustes: {
                            autor: string | null;
                            cantidad: number;
                            creado: string;
                            motivo: string;
                            periodo: string;
                        }[];
                        metrica: components["schemas"]["MetricaConsumo"];
                        nombre: string;
                        periodos: {
                            correcciones: number;
                            medido: number | null;
                            periodo: string;
                            total: number;
                        }[];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdConsumoAjustes: {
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
                    cantidad: number;
                    metrica: components["schemas"]["MetricaConsumo"];
                    motivo: string;
                    /** @description El mes (AAAA-MM). */
                    periodo: string;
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
    putOrganizacionesByIdCuotasByMetrica: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                metrica: components["schemas"]["MetricaConsumo"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    aviso?: number | null;
                    /** @description Con límite duro no se da de alta más al llegar; si no, solo se avisa. */
                    duro?: boolean;
                    limite?: number | null;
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
    getOrganizacionesByIdDerechos: {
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
                    "application/json": components["schemas"]["DerechoUso"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdDerechos: {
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
                "application/json": components["schemas"]["EntradaDerecho"] & unknown;
            };
        };
        responses: {
            /** @description Creado */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ImpactoDerecho"] & {
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdDerechosSimular: {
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
                "application/json": components["schemas"]["EntradaDerecho"];
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ImpactoDerecho"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdEmergencia: {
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
                        accesos: {
                            desde: string;
                            /** @enum {string} */
                            estado: "en_curso" | "por_revisar" | "revisado";
                            hasta: string;
                            id: number;
                            justificado: boolean | null;
                            motivo: string;
                            nota: string;
                            puede_revisar: boolean;
                            revisado: string | null;
                            revisado_por: string | null;
                            usuario: string;
                            usuario_id: number;
                        }[];
                        personas: {
                            designada: boolean;
                            id: number;
                            nombre: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putOrganizacionesByIdEmergenciaPersonasByPersona: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                persona: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    designada: boolean;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdEntornosPrueba: {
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
                    /**
                     * @description Para qué es el entorno. Si no se dice, «pruebas».
                     * @enum {string}
                     */
                    ambito?: "desarrollo" | "pruebas" | "preproduccion" | "formacion" | "simulacion";
                    nombre?: string;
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
                        copiado: {
                            activos: number;
                            almacenes: number;
                            existencias: number;
                            planes: number;
                            puntos: number;
                            ubicaciones: number;
                        };
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdEstado: {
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
                    estado: components["schemas"]["EstadoOrganizacion"];
                    motivo?: string;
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
                        estado: components["schemas"]["EstadoOrganizacion"];
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdPermisos: {
        parameters: {
            query: {
                permiso?: components["schemas"]["Permiso"];
                usuario_id: number;
            };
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
                        /** @description Si puede entrar a trabajar en ella (si no, no tiene ningún permiso allí) */
                        acceso: boolean;
                        /** @description Cuántas máquinas tiene permitidas, o null si todas */
                        activos_limitados: number | null;
                        decision: boolean | null;
                        descartados: {
                            /** @enum {string} */
                            motivo: "prohibido" | "solo_central" | "entorno_prueba";
                            permiso: components["schemas"]["Permiso"];
                            texto: string;
                        }[];
                        organizacion_id: number;
                        permisos: {
                            origenes: {
                                hasta: string | null;
                                organizacion_id: number | null;
                                texto: string;
                                /** @enum {string} */
                                tipo: "rol" | "rol_propio" | "propio" | "alcance" | "delegacion" | "emergencia" | "soporte";
                            }[];
                            permiso: components["schemas"]["Permiso"];
                        }[];
                        soporte: boolean;
                        usuario_id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdPuestaEnMarcha: {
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
                        estado: components["schemas"]["EstadoOrganizacion"];
                        pasos: {
                            /** @enum {string|null} */
                            apartado: "datos" | "configuracion" | "derechos" | "administradores" | null;
                            /** @enum {string} */
                            clave: "responsable" | "arriba" | "derecho" | "configuracion" | "personas" | "ubicaciones";
                            detalle: string;
                            falta: string;
                            hecho: boolean;
                            nombre: string;
                            obligatorio: boolean;
                            ruta: string | null;
                        }[];
                        preparacion: {
                            /** @enum {string} */
                            estado: "lista" | "usable" | "incompleta";
                            falta: string[];
                            hechos: number;
                            porcentaje: number;
                            total: number;
                        };
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdRetencion: {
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
                        bloqueos: {
                            categoria: string | null;
                            expediente: string;
                            id: number;
                            levantado: string | null;
                            levantado_por: string | null;
                            motivo: string;
                            motivo_levantar: string | null;
                            puesto: string;
                            puesto_por: string | null;
                        }[];
                        categorias: {
                            clave: string;
                            nombre: string;
                        }[];
                        politicas: {
                            base: string;
                            cambiada: string;
                            cambiada_por: string | null;
                            categoria: string;
                            dias: number;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdRetencion: {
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
                    base?: string;
                    /** @enum {string} */
                    categoria: "ordenes" | "auditoria" | "documentos" | "personas" | "medidas" | "almacen" | "costes";
                    dias?: number | null;
                    motivo: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getOrganizacionesByIdTransferencias: {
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
                        deshecha: string | null;
                        destino: string;
                        destino_id: number;
                        /** @enum {string} */
                        estado: "propuesta" | "hecha" | "rechazada" | "deshecha";
                        id: number;
                        manifiesto: components["schemas"]["CopiaEntorno"];
                        motivo: string;
                        motivo_cierre: string | null;
                        origen_id: number;
                        propuesta: string;
                        propuesta_por: string | null;
                        resuelta: string | null;
                        resuelta_por: string | null;
                        resultado: components["schemas"]["ResultadoTransferencia"] | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdTransferencias: {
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
                    destino_id: number;
                    motivo: string;
                };
            };
        };
        responses: {
            /** @description Propuesta */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        id: number;
                        manifiesto: components["schemas"]["CopiaEntorno"];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdTransferenciasByTidAprobar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                tid: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Hecha */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ResultadoTransferencia"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdTransferenciasByTidDeshacer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                tid: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo: string;
                };
            };
        };
        responses: {
            /** @description Deshecha */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postOrganizacionesByIdTransferenciasByTidRechazar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                tid: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    motivo: string;
                };
            };
        };
        responses: {
            /** @description Rechazada */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getPanel: {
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
                        caducidades: {
                            /** @enum {string} */
                            estado: "caducada" | "pronto";
                            fecha: string;
                            id: number;
                            nombre: string;
                            /** @enum {string} */
                            tipo: "calibracion" | "instrumento" | "habilitacion" | "homologacion";
                        }[];
                        coste_mes: {
                            externo: number;
                            mes: string;
                            total: number;
                        } | null;
                        gastos_por_aprobar: {
                            activo_codigo: string;
                            importe: number;
                            orden_id: number;
                            titulo: string;
                        }[];
                        maquinas_paradas: number;
                        moneda: {
                            codigo: string;
                            simbolo: string;
                        };
                        ordenes: {
                            abiertas: number;
                            atrasadas: number;
                            avisos: number;
                            horas_pendientes: number;
                            por_ejecucion: {
                                externa: number;
                                interna: number;
                                mixta: number;
                            };
                            por_tipo: {
                                correctiva: number;
                                mejora: number;
                                preventiva: number;
                            };
                            preventivas_atrasadas: number;
                            urgentes: number;
                        };
                        organizacion: string;
                        soporte_pendiente: number;
                        stock: {
                            a_pedir: number;
                            articulos: {
                                codigo: string;
                                descripcion: string;
                                disponible: number;
                                id: number;
                                /** @enum {string} */
                                nivel: "critico" | "seguridad";
                            }[];
                            critico: number;
                            seguridad: number;
                        } | null;
                        sugerencias_nuevas: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getParadas: {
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
                        desde: string;
                        /** @enum {string} */
                        estado: "propuesta" | "acordada" | "terminada" | "cancelada";
                        hasta: string;
                        hechos: number;
                        id: number;
                        maquinas: string | null;
                        nombre: string;
                        responsable: string | null;
                        trabajos: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postParadas: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activos: number[];
                    contingencia?: string;
                    copiar_de?: number | null;
                    desde: string;
                    fines_de_semana?: boolean;
                    hasta: string;
                    hora?: string;
                    horas_dia?: number;
                    motivo?: string;
                    nombre: string;
                    objetivo?: string;
                    responsable_id?: number | null;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getParadasById: {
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
                        acordada: string | null;
                        acordada_con: string;
                        acordada_por: string | null;
                        activos: {
                            codigo: string;
                            id: number;
                            nombre: string;
                        }[];
                        bases: {
                            creado: string;
                            creado_por: string | null;
                            id: number;
                            motivo: string;
                            trabajos: {
                                fin: string;
                                horas: number;
                                inicio: string;
                                nombre: string;
                                trabajo_id: number | null;
                            }[];
                        }[];
                        caben: number;
                        candidatas: {
                            activo_codigo: string;
                            horas_estimadas: number | null;
                            id: number;
                            titulo: string;
                        }[];
                        conclusion: string;
                        contingencia: string;
                        desde: string;
                        desviacion: number | null;
                        /** @enum {string} */
                        estado: "propuesta" | "acordada" | "terminada" | "cancelada";
                        fines_de_semana: boolean;
                        hasta: string;
                        hora: string;
                        horas: number;
                        horas_dia: number;
                        id: number;
                        nombre: string;
                        objetivo: string;
                        real_desde: string | null;
                        real_hasta: string | null;
                        responsable: string | null;
                        responsable_id: number | null;
                        trabajos: {
                            antes: {
                                desfase: number;
                                id: number;
                                obligatoria: boolean;
                                /** @enum {string} */
                                tipo: "FC" | "CC" | "FF" | "CF";
                            }[];
                            asignado: string | null;
                            asignado_id: number | null;
                            critico: boolean;
                            desde: string;
                            /** @enum {string} */
                            fase: "preparacion" | "intervencion" | "pruebas" | "retorno";
                            fin: number;
                            hasta: string;
                            holgura: number;
                            holgura_libre: number;
                            horas: number;
                            id: number;
                            inicio: number;
                            no_antes: number;
                            nombre: string;
                            optimista: number | null;
                            orden_estado: string | null;
                            orden_id: number | null;
                            pesimista: number | null;
                            real_fin: string | null;
                            real_inicio: string | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putParadasById: {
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
                    activos: number[];
                    contingencia?: string;
                    copiar_de?: number | null;
                    desde: string;
                    fines_de_semana?: boolean;
                    hasta: string;
                    hora?: string;
                    horas_dia?: number;
                    motivo?: string;
                    nombre: string;
                    objetivo?: string;
                    responsable_id?: number | null;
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
    deleteParadasById: {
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
    postParadasByIdBases: {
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
                    motivo: string;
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
    postParadasByIdEstado: {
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
                    estado: "propuesta" | "acordada" | "terminada" | "cancelada";
                    nota?: string;
                    real_desde?: string | null;
                    real_hasta?: string | null;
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
    postParadasByIdProgramar: {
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
                        ordenes: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postParadasByIdTrabajos: {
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
                    antes?: {
                        desfase?: number;
                        id: number;
                        obligatoria?: boolean;
                        /** @enum {string} */
                        tipo?: "FC" | "CC" | "FF" | "CF";
                    }[];
                    /** @enum {string} */
                    fase: "preparacion" | "intervencion" | "pruebas" | "retorno";
                    horas: number;
                    no_antes?: number;
                    nombre: string;
                    optimista?: number | null;
                    orden_id?: number | null;
                    pesimista?: number | null;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putParadasByIdTrabajosByTrabajo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                trabajo: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    antes?: {
                        desfase?: number;
                        id: number;
                        obligatoria?: boolean;
                        /** @enum {string} */
                        tipo?: "FC" | "CC" | "FF" | "CF";
                    }[];
                    /** @enum {string} */
                    fase: "preparacion" | "intervencion" | "pruebas" | "retorno";
                    horas: number;
                    no_antes?: number;
                    nombre: string;
                    optimista?: number | null;
                    orden_id?: number | null;
                    pesimista?: number | null;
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
    deleteParadasByIdTrabajosByTrabajo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                trabajo: number;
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
    postParadasByIdTrabajosByTrabajoHecho: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                trabajo: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    hecho: boolean;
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
    getPersonasById: {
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
                        /** @description Ya no trabaja aquí o su cuenta está de baja. No se enseña cómo contactar. */
                        baja: boolean;
                        /** @description El de contacto o, si no tiene, el de su cuenta */
                        email: string | null;
                        /** @description El nombre de la especialidad, o vacío */
                        especialidad: string;
                        funciones: string;
                        /** @description Quien pregunta puede abrir su ficha completa */
                        gestionable: boolean;
                        id: number;
                        nombre: string;
                        organizacion: string;
                        puesto: string;
                        rol: components["schemas"]["Rol"];
                        tecnica: boolean;
                        telefono: string | null;
                        ultima_conexion: string | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getPlan: {
        parameters: {
            query?: {
                desde?: string;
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
                        /** @description Trabajo pendiente (backlog) en horas y en semanas de capacidad del equipo */
                        cartera: {
                            capacidad_semanal: number;
                            horas: number;
                            ordenes: number;
                            semanas: number | null;
                            sin_estimar: number;
                        };
                        desde: string;
                        hasta: string;
                        ordenes: {
                            activo_codigo: string;
                            activo_id: number;
                            asignado_id: number | null;
                            creada: string;
                            /** @enum {string} */
                            criticidad: "A" | "B" | "C";
                            especialidad: string;
                            /** @enum {string} */
                            estado: "pendiente" | "asignada" | "en_curso" | "en_espera";
                            fecha_programada: string | null;
                            horas_estimadas: number | null;
                            id: number;
                            /** @enum {integer} */
                            maquina_parada: 0 | 1;
                            modalidad: string;
                            permiso: string;
                            permiso_autorizado: string | null;
                            prioridad: number;
                            /** @enum {string} */
                            tipo: "correctiva" | "preventiva" | "mejora";
                            titulo: string;
                        }[];
                        personas: {
                            dias: {
                                dia: string;
                                horas: number;
                                libres: number;
                                /** @enum {string|null} */
                                motivo: "no_esta" | "cerrado" | "libra" | null;
                            }[];
                            especialidad: string;
                            horas_dia: number;
                            horas_semana: number;
                            id: number;
                            nombre: string;
                        }[];
                        ventanas: {
                            activo_codigo: string | null;
                            activo_id: number | null;
                            desde: string;
                            hasta: string;
                            id: number;
                            motivo: string;
                            parada_id: number | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postPlanVentanas: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    /** Format: date */
                    desde: string;
                    /** Format: date */
                    hasta: string;
                    motivo?: string;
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
    deletePlanVentanasById: {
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
    getPlanesById: {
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
                    "application/json": components["schemas"]["Plan"] & {
                        cambios: {
                            creado: string;
                            detalle: string;
                            motivo: string;
                            /** @enum {string} */
                            que: "creado" | "cambiado" | "parado" | "en_uso" | "aplazado" | "saltado";
                            usuario: string | null;
                        }[];
                        ordenes: {
                            estado: string;
                            hecha: string | null;
                            id: number;
                            limite: string | null;
                            /** @description El día que tocaba, si se sabe */
                            toca: string | null;
                            /** @description La versión del plan con la que se creó */
                            version: number | null;
                        }[];
                        /** @description La más nueva primero */
                        versiones: {
                            cada_horas: number | null;
                            cambios: string;
                            comentario: string;
                            creado: string;
                            decide: string | null;
                            decidida: string | null;
                            desde: string | null;
                            /** @enum {string} */
                            estado: "pendiente" | "aprobada" | "vigente" | "sustituida" | "rechazada" | "retirada";
                            /** @enum {string} */
                            frecuencia_tipo: "dias" | "meses" | "horas";
                            frecuencia_valor: number;
                            id: number;
                            instrucciones: string;
                            motivo: string;
                            pedida: string | null;
                            pedida_por: number | null;
                            titulo: string;
                            version: number | null;
                            vigente: string | null;
                        }[];
                    };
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
                    "application/json": {
                        ok: boolean;
                        /** @description Lo que dice el plan no cambia hasta que lo apruebe otra persona */
                        por_aprobar: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postPlanesByIdAplazar: {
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
                    fecha: string;
                    motivo: string;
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
    postPlanesByIdOrden: {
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
    postPlanesByIdPlantilla: {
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
    postPlanesByIdSaltar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": {
                    motivo?: string;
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
                        proxima_fecha: string | null;
                        proximas_horas: number | null;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postPlanesByIdVersion: {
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
                    accion: "aprobar" | "rechazar" | "retirar";
                    /** @description Obligatorio para rechazar */
                    comentario?: string;
                    /** @description El cambio que se decide */
                    id: number;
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
    getPlanesPrevision: {
        parameters: {
            query?: {
                /** @description Cuántos meses, contando el de hoy */
                meses?: number;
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
                        /** @description Las horas de cada especialidad, mes a mes */
                        especialidades: {
                            especialidad: string;
                            horas: number[];
                        }[];
                        hasta: string;
                        hoy: string;
                        meses: {
                            /** @description Horas que pueden dar los técnicos ese mes */
                            capacidad: number;
                            horas: number;
                            /** @description AAAA-MM */
                            mes: string;
                            veces: number;
                        }[];
                        planes: {
                            activo_codigo: string;
                            activo_id: number;
                            activo_nombre: string;
                            especialidad: string;
                            /** @description Lo que lleva cada vez, según su gama */
                            horas: number | null;
                            id: number;
                            primera: string;
                            titulo: string;
                            /** @description Cuántas veces toca cada mes */
                            veces: number[];
                        }[];
                        /** @description Null si no se puede ver el almacén */
                        repuestos: {
                            codigo: string;
                            descripcion: string;
                            /** @description Lo que hay menos lo reservado */
                            disponible: number;
                            en_camino: number;
                            /** @description El primer día en que no llega lo que hay */
                            falta_el: string | null;
                            faltan: number;
                            id: number;
                            necesario: number;
                            /** @description Ese día menos el plazo del proveedor */
                            pedir_antes: string | null;
                            unidad: string;
                        }[] | null;
                        /** @description Los planes por horas de máquinas de las que no se sabe cuánto se usan */
                        sin_uso: {
                            activo_codigo: string;
                            activo_id: number;
                            activo_nombre: string;
                            id: number;
                            titulo: string;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getPlantillasTecnicasByClase: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                clase: number;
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
                        campos: {
                            ayuda: string;
                            /** @description Su nombre interno; vacío si es nuevo */
                            clave: string;
                            decimales: number;
                            maximo: number | null;
                            minimo: number | null;
                            nombre: string;
                            opciones: string[];
                            /** @enum {string} */
                            tipo: "texto" | "numero" | "fecha" | "si_no" | "opcion";
                            unidad: string;
                        }[];
                        puede_cambiar: boolean;
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putPlantillasTecnicasByClase: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                clase: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    campos: {
                        ayuda?: string;
                        /** @description Su nombre interno; vacío si es nuevo */
                        clave?: string;
                        decimales?: number;
                        maximo?: number | null;
                        minimo?: number | null;
                        nombre: string;
                        opciones?: string[];
                        /** @enum {string} */
                        tipo: "texto" | "numero" | "fecha" | "si_no" | "opcion";
                        unidad?: string;
                    }[];
                    motivo: string;
                    version: number;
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
    postPlantillasTecnicasByClaseImpacto: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                clase: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    campos: {
                        ayuda?: string;
                        /** @description Su nombre interno; vacío si es nuevo */
                        clave?: string;
                        decimales?: number;
                        maximo?: number | null;
                        minimo?: number | null;
                        nombre: string;
                        opciones?: string[];
                        /** @enum {string} */
                        tipo: "texto" | "numero" | "fecha" | "si_no" | "opcion";
                        unidad?: string;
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
                        /** @description Sigue, pero con otro tipo o unidad */
                        cambia: boolean;
                        /** @description Las que ya lo tienen puesto */
                        maquinas: number;
                        nombre: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getPlazosAtencion: {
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
                        cambiada: string | null;
                        cambiada_por: string | null;
                        /** @description Hay un horario del taller puesto */
                        con_horario: boolean;
                        heredada_de: string | null;
                        /** @description Una fila por gravedad y una columna por urgencia, de más a menos */
                        matriz: number[][];
                        motivo: string;
                        plazos: {
                            /** @enum {string} */
                            hito: "revisar" | "empezar" | "resolver";
                            horas: number;
                            /** @description Solo cuenta el horario del taller */
                            laboral: boolean;
                            prioridad: number;
                        }[];
                        puede_cambiar: boolean;
                        /** @description 0 si nadie ha puesto nada */
                        version: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putPlazosAtencion: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    matriz: number[][];
                    motivo: string;
                    plazos: {
                        /** @enum {string} */
                        hito: "revisar" | "empezar" | "resolver";
                        horas: number;
                        /** @description Solo cuenta el horario del taller */
                        laboral?: boolean;
                        prioridad: number;
                    }[];
                    version: number;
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
                    /** @description Cargar además los datos de demostración */
                    demo?: boolean;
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
    getProduccion: {
        parameters: {
            query?: {
                activo_id?: number;
                desde?: string;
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
                        activo_codigo: string;
                        activo_id: number;
                        fecha: string;
                        id: number;
                        minutos_parada: number;
                        minutos_planificados: number;
                        piezas: number;
                        piezas_buenas: number;
                        turno: string;
                        usuario: string | null;
                        usuario_id: number | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postProduccion: {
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
                    /** Format: date */
                    fecha: string;
                    minutos_parada?: number;
                    minutos_planificados: number;
                    piezas?: number;
                    piezas_buenas?: number;
                    turno?: string;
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
    deleteProduccionById: {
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
                    alcance_homologacion?: string;
                    codigo: string;
                    contacto?: string;
                    direccion?: string;
                    email?: string;
                    homologado?: boolean;
                    homologado_hasta?: string | null;
                    nif?: string;
                    nombre: string;
                    notas?: string;
                    /** @description Importe mínimo por pedido; si no se manda, se deja el que tenga */
                    pedido_minimo?: number | null;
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
                            /** @description De las llegadas y soluciones con horas pactadas, cuántas fueron a tiempo */
                            compromisos_cumplidos_pct: number | null;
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
                    alcance_homologacion?: string;
                    codigo: string;
                    contacto?: string;
                    direccion?: string;
                    email?: string;
                    homologado?: boolean;
                    homologado_hasta?: string | null;
                    nif?: string;
                    nombre: string;
                    notas?: string;
                    /** @description Importe mínimo por pedido; si no se manda, se deja el que tenga */
                    pedido_minimo?: number | null;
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
    getProyectos: {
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
                        acciones: number;
                        acciones_abiertas: number;
                        aprendido: string;
                        esfuerzo: number;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado" | "cancelado";
                        /** @enum {string} */
                        fase: "planificar" | "hacer" | "comprobar" | "actuar" | "definir" | "medir" | "analizar" | "mejorar" | "controlar";
                        fecha_limite: string | null;
                        id: number;
                        impacto: number;
                        logro: number | null;
                        /** @enum {string} */
                        metodo: "pdca" | "dmaic";
                        objetivo: number | null;
                        partida: number | null;
                        prioridad: number;
                        responsable: string | null;
                        responsable_id: number | null;
                        riesgo: number;
                        titulo: string;
                        ultimo: number | null;
                        unidad: string;
                        vuelta: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postProyectos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    analisis_id?: number | null;
                    esfuerzo?: number;
                    fecha_limite?: string | null;
                    impacto?: number;
                    medida: string;
                    /** @enum {string} */
                    metodo?: "pdca" | "dmaic";
                    objetivo?: number | null;
                    partida?: number | null;
                    partida_fuente?: string;
                    problema: string;
                    responsable_id?: number | null;
                    riesgo?: number;
                    sugerencia_id?: number | null;
                    titulo: string;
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
    getProyectosById: {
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
                        acciones: number;
                        acciones_abiertas: number;
                        analisis: string | null;
                        analisis_id: number | null;
                        aprendido: string;
                        cerrado: string | null;
                        creado: string;
                        entregas: {
                            creado: string | null;
                            /** @enum {string} */
                            fase: "planificar" | "hacer" | "comprobar" | "actuar" | "definir" | "medir" | "analizar" | "mejorar" | "controlar";
                            id: number | null;
                            nota: string;
                            requisito_id: number;
                            texto: string;
                            usuario: string | null;
                        }[];
                        esfuerzo: number;
                        /** @enum {string} */
                        estado: "abierto" | "cerrado" | "cancelado";
                        falta: string[];
                        /** @enum {string} */
                        fase: "planificar" | "hacer" | "comprobar" | "actuar" | "definir" | "medir" | "analizar" | "mejorar" | "controlar";
                        fecha_limite: string | null;
                        fijado: boolean;
                        id: number;
                        impacto: number;
                        lista_acciones: components["schemas"]["Accion"][];
                        logro: number | null;
                        medida: string;
                        medidas: {
                            fecha: string;
                            id: number;
                            nota: string;
                            usuario: string | null;
                            valor: number;
                        }[];
                        /** @enum {string} */
                        metodo: "pdca" | "dmaic";
                        objetivo: number | null;
                        partida: number | null;
                        partida_fuente: string;
                        pasos: {
                            creado: string;
                            /** @enum {string} */
                            fase: "planificar" | "hacer" | "comprobar" | "actuar" | "definir" | "medir" | "analizar" | "mejorar" | "controlar";
                            /** @enum {string} */
                            que: "pasar" | "volver" | "otra_vuelta" | "cerrar" | "cancelar";
                            texto: string;
                            usuario: string | null;
                            vuelta: number;
                        }[];
                        prioridad: number;
                        problema: string;
                        puede_cambiar: boolean;
                        puede_llevar: boolean;
                        responsable: string | null;
                        responsable_id: number | null;
                        riesgo: number;
                        sugerencia_id: number | null;
                        titulo: string;
                        ultimo: number | null;
                        unidad: string;
                        vuelta: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putProyectosById: {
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
                    analisis_id?: number | null;
                    esfuerzo?: number;
                    fecha_limite?: string | null;
                    impacto?: number;
                    medida: string;
                    /** @enum {string} */
                    metodo?: "pdca" | "dmaic";
                    objetivo?: number | null;
                    partida?: number | null;
                    partida_fuente?: string;
                    problema: string;
                    responsable_id?: number | null;
                    riesgo?: number;
                    sugerencia_id?: number | null;
                    titulo: string;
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
    postProyectosByIdEntregas: {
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
                    nota: string;
                    requisito_id: number;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deleteProyectosByIdEntregasByEntrega: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                entrega: number;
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
    postProyectosByIdMedidas: {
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
                    fecha: string;
                    nota?: string;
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
                    "application/json": components["schemas"]["Id"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deleteProyectosByIdMedidasByMedida: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                medida: number;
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
    postProyectosByIdPaso: {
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
                    que: "pasar" | "volver" | "otra_vuelta" | "cerrar" | "cancelar";
                    texto: string;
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
    getProyectosRequisitos: {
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
                        /** @enum {string} */
                        fase: "planificar" | "hacer" | "comprobar" | "actuar" | "definir" | "medir" | "analizar" | "mejorar" | "controlar";
                        id: number;
                        texto: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postProyectosRequisitos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @enum {string} */
                    fase: "planificar" | "hacer" | "comprobar" | "actuar" | "definir" | "medir" | "analizar" | "mejorar" | "controlar";
                    texto: string;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deleteProyectosRequisitosById: {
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
                            /** @description 1 si el aparato medía mal y la medida no se ha dado por buena */
                            en_duda: number | null;
                            fecha: string;
                            id: number;
                            instrumento: string | null;
                            instrumento_id: number | null;
                            /** @enum {string} */
                            nivel: "sin_datos" | "normal" | "alerta" | "alarma";
                            usuario: string | null;
                            usuario_id: number | null;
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
                    instrumento_id?: number | null;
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
    getRestricciones: {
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
                        campos: {
                            cambiar: components["schemas"]["Permiso"] | null;
                            campo: string;
                            heredada: boolean;
                            motivo: string;
                            nombre: string;
                            organizacion: string | null;
                            organizacion_id: number | null;
                            recurso: string;
                            ver: components["schemas"]["Permiso"] | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putRestriccionesByRecursoByCampo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                campo: string;
                recurso: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    cambiar?: components["schemas"]["Permiso"] | null;
                    motivo: string;
                    ver?: components["schemas"]["Permiso"] | null;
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
    deleteRestriccionesByRecursoByCampo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                campo: string;
                recurso: string;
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
    getRestriccionesMias: {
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
                        activos: {
                            fijos: string[];
                            ocultos: string[];
                        };
                        personas: {
                            fijos: string[];
                            ocultos: string[];
                        };
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getRoles: {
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
                        /** @description Los que solo valen desde la organización central y no se añaden a un rol propio. */
                        centrales: components["schemas"]["Permiso"][];
                        permisos: components["schemas"]["Permiso"][];
                        plantillas: {
                            nombre: string;
                            permisos: components["schemas"]["Permiso"][];
                            rol: components["schemas"]["Rol"];
                        }[];
                        roles: {
                            activo: boolean;
                            actualizado: string;
                            anadidos: components["schemas"]["Permiso"][];
                            descripcion: string;
                            /** @description Es de una organización de encima; se cambia allí. */
                            heredado: boolean;
                            id: number;
                            nombre: string;
                            organizacion: string;
                            organizacion_id: number;
                            permisos: components["schemas"]["Permiso"][];
                            personas: number;
                            plantilla: components["schemas"]["Rol"];
                            quitados: components["schemas"]["Permiso"][];
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postRoles: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Lo que cambia de la plantilla. concedido true lo añade; false lo quita. */
                    cambios: {
                        concedido: boolean;
                        permiso: components["schemas"]["Permiso"];
                    }[];
                    descripcion?: string;
                    nombre: string;
                    plantilla: components["schemas"]["Rol"];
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putRolesById: {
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
                    /** @description Lo que cambia de la plantilla. concedido true lo añade; false lo quita. */
                    cambios?: {
                        concedido: boolean;
                        permiso: components["schemas"]["Permiso"];
                    }[];
                    descripcion?: string;
                    motivo?: string;
                    nombre?: string;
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
    deleteRolesById: {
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
    getRondas: {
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
                        descripcion: string;
                        id: number;
                        nombre: string;
                        puntos: number;
                        /** @description Puntos a los que ya les toca medida */
                        toca_medir: number;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postRondas: {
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
                    descripcion?: string;
                    nombre: string;
                    /** @description Puntos de medida en el orden del recorrido */
                    puntos: number[];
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
    getRondasById: {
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
                        /** @enum {integer} */
                        activo: 0 | 1;
                        descripcion: string;
                        id: number;
                        nombre: string;
                        puntos: components["schemas"]["PuntoMedida"][];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putRondasById: {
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
                    /** @description Puntos de medida en el orden del recorrido */
                    puntos: number[];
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
    getSistemaCalidad: {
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
                        alcances: {
                            alcance: string;
                            centros: string;
                            desde: string;
                            exclusiones: string;
                            id: number;
                            usuario: string | null;
                        }[];
                        hoy: string;
                        procesos: {
                            da_a: {
                                proceso_id: number;
                                que: string;
                            }[];
                            documentos: {
                                id: number;
                                nombre: string;
                            }[];
                            entradas: string;
                            habilitacion: string | null;
                            habilitacion_nombre: string | null;
                            id: number;
                            nombre: string;
                            para_que: string;
                            recursos: string;
                            requisitos: number;
                            responsable: string | null;
                            responsable_id: number | null;
                            retirado: boolean;
                            riesgos: number;
                            salidas: string;
                            /** @enum {string} */
                            tipo: "direccion" | "principal" | "apoyo";
                        }[];
                        puede: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadAlcance: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    alcance: string;
                    centros?: string;
                    desde?: string | null;
                    exclusiones?: string;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSistemaCalidadObjetivos: {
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
                        indicadores: {
                            codigo: string;
                            /** @enum {string} */
                            cuenta: "periodo" | "corte";
                            formula: string;
                            nombre: string;
                            /** @enum {string} */
                            sentido: "sube" | "baja" | "sin";
                            unidad: string;
                        }[];
                        objetivos: {
                            cerrado: string | null;
                            como: string;
                            /** @enum {string} */
                            cuenta: "periodo" | "corte";
                            decimales: number;
                            /** @enum {string} */
                            estado: "abierto" | "cumplido" | "no_cumplido" | "retirado";
                            id: number;
                            indicador: string;
                            indicador_nombre: string;
                            llega: boolean | null;
                            meses: number;
                            meta: number;
                            motivo: string;
                            nota: string;
                            plazo: string;
                            proceso: string | null;
                            proceso_id: number | null;
                            responsable: string | null;
                            responsable_id: number | null;
                            /** @enum {string} */
                            sentido: "sube" | "baja" | "sin";
                            titulo: string;
                            unidad: string;
                            valor: number | null;
                        }[];
                        puede: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadObjetivos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    como?: string;
                    indicador: string;
                    meses?: number;
                    meta: number;
                    plazo: string;
                    proceso_id?: number | null;
                    responsable_id?: number | null;
                    titulo: string;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putSistemaCalidadObjetivosById: {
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
                    como?: string;
                    indicador: string;
                    meses?: number;
                    meta: number;
                    plazo: string;
                    proceso_id?: number | null;
                    responsable_id?: number | null;
                    titulo: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadObjetivosByIdCerrar: {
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
                    accion: "terminar" | "retirar";
                    motivo?: string;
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
                        estado: "cumplido" | "no_cumplido" | "retirado";
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadProcesos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    da_a?: {
                        proceso_id: number;
                        que: string;
                    }[];
                    documentos?: number[];
                    entradas?: string;
                    habilitacion?: string | null;
                    nombre: string;
                    para_que?: string;
                    recursos?: string;
                    responsable_id?: number | null;
                    retirado?: boolean;
                    salidas?: string;
                    /** @enum {string} */
                    tipo: "direccion" | "principal" | "apoyo";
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putSistemaCalidadProcesosById: {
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
                    da_a?: {
                        proceso_id: number;
                        que: string;
                    }[];
                    documentos?: number[];
                    entradas?: string;
                    habilitacion?: string | null;
                    nombre: string;
                    para_que?: string;
                    recursos?: string;
                    responsable_id?: number | null;
                    retirado?: boolean;
                    salidas?: string;
                    /** @enum {string} */
                    tipo: "direccion" | "principal" | "apoyo";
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSistemaCalidadRequisitos: {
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
                        aplica: boolean;
                        como: string;
                        desde: string | null;
                        edicion: string;
                        fuente: string;
                        hasta: string | null;
                        id: number;
                        /** @enum {string} */
                        origen: "cliente" | "fabricante" | "organizacion" | "norma";
                        proceso: string | null;
                        proceso_id: number | null;
                        que: string;
                        responsable: string | null;
                        responsable_id: number | null;
                        revisar: string | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadRequisitos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    aplica?: boolean;
                    como?: string;
                    desde?: string | null;
                    edicion?: string;
                    fuente: string;
                    hasta?: string | null;
                    /** @enum {string} */
                    origen: "cliente" | "fabricante" | "organizacion" | "norma";
                    proceso_id?: number | null;
                    que: string;
                    responsable_id?: number | null;
                    revisar?: string | null;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putSistemaCalidadRequisitosById: {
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
                    aplica?: boolean;
                    como?: string;
                    desde?: string | null;
                    edicion?: string;
                    fuente: string;
                    hasta?: string | null;
                    /** @enum {string} */
                    origen: "cliente" | "fabricante" | "organizacion" | "norma";
                    proceso_id?: number | null;
                    que: string;
                    responsable_id?: number | null;
                    revisar?: string | null;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSistemaCalidadRevisiones: {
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
                        abiertas: number;
                        acciones: number;
                        desde: string;
                        /** @enum {string} */
                        estado: "preparando" | "cerrada";
                        fecha: string;
                        hasta: string;
                        id: number;
                        proxima: string | null;
                        responsable: string | null;
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadRevisiones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    asistentes?: string;
                    cambios?: string;
                    clientes?: string;
                    decisiones?: string;
                    desde: string;
                    fecha: string;
                    hasta: string;
                    mejoras?: string;
                    proxima?: string | null;
                    recursos?: string;
                    responsable_id?: number | null;
                    titulo: string;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSistemaCalidadRevisionesById: {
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
                        acciones: components["schemas"]["Accion"][];
                        antes: {
                            acciones: components["schemas"]["Accion"][];
                            decisiones: string;
                            id: number;
                            titulo: string;
                        } | null;
                        asistentes: string;
                        cambios: string;
                        cerrada: string | null;
                        cerrada_por: string | null;
                        cifras: {
                            acciones_hechas: number;
                            acciones_no_eficaces: number;
                            acciones_vencidas: number;
                            auditorias: number;
                            controles: number;
                            controles_rechazados: number;
                            nc_abiertas: number;
                            nc_nuevas: number;
                            oportunidades: number;
                            proveedores: number;
                            riesgos_altos: number;
                        };
                        clientes: string;
                        decisiones: string;
                        desde: string;
                        /** @enum {string} */
                        estado: "preparando" | "cerrada";
                        falta: string[];
                        fecha: string;
                        hasta: string;
                        id: number;
                        mejoras: string;
                        objetivos: {
                            cerrado: string | null;
                            como: string;
                            /** @enum {string} */
                            cuenta: "periodo" | "corte";
                            decimales: number;
                            /** @enum {string} */
                            estado: "abierto" | "cumplido" | "no_cumplido" | "retirado";
                            id: number;
                            indicador: string;
                            indicador_nombre: string;
                            llega: boolean | null;
                            meses: number;
                            meta: number;
                            motivo: string;
                            nota: string;
                            plazo: string;
                            proceso: string | null;
                            proceso_id: number | null;
                            responsable: string | null;
                            responsable_id: number | null;
                            /** @enum {string} */
                            sentido: "sube" | "baja" | "sin";
                            titulo: string;
                            unidad: string;
                            valor: number | null;
                        }[];
                        proxima: string | null;
                        puede: boolean;
                        recursos: string;
                        responsable: string | null;
                        responsable_id: number | null;
                        titulo: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putSistemaCalidadRevisionesById: {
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
                    asistentes?: string;
                    cambios?: string;
                    clientes?: string;
                    decisiones?: string;
                    desde: string;
                    fecha: string;
                    hasta: string;
                    mejoras?: string;
                    proxima?: string | null;
                    recursos?: string;
                    responsable_id?: number | null;
                    titulo: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadRevisionesByIdEstado: {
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
                    accion: "cerrar" | "reabrir" | "descartar";
                    motivo?: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSistemaCalidadRiesgos: {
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
                        acciones: number;
                        cerrado: string | null;
                        id: number;
                        impacto: number;
                        /** @enum {string} */
                        nivel: "bajo" | "medio" | "alto";
                        probabilidad: number;
                        proceso: string | null;
                        proceso_id: number | null;
                        responsable: string | null;
                        responsable_id: number | null;
                        revisar: string | null;
                        /** @enum {string} */
                        tipo: "riesgo" | "oportunidad";
                        titulo: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadRiesgos: {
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
                    impacto: number;
                    probabilidad: number;
                    proceso_id?: number | null;
                    responsable_id?: number | null;
                    revisar?: string | null;
                    /** @enum {string} */
                    tipo: "riesgo" | "oportunidad";
                    titulo: string;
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSistemaCalidadRiesgosById: {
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
                        acciones: number;
                        cerrado: string | null;
                        cerrado_motivo: string;
                        cerrado_por: string | null;
                        descripcion: string;
                        id: number;
                        impacto: number;
                        lista_acciones: components["schemas"]["Accion"][];
                        /** @enum {string} */
                        nivel: "bajo" | "medio" | "alto";
                        probabilidad: number;
                        proceso: string | null;
                        proceso_id: number | null;
                        puede: boolean;
                        responsable: string | null;
                        responsable_id: number | null;
                        revisar: string | null;
                        /** @enum {string} */
                        tipo: "riesgo" | "oportunidad";
                        titulo: string;
                        valoraciones: {
                            creado: string;
                            impacto: number;
                            motivo: string;
                            /** @enum {string} */
                            nivel: "bajo" | "medio" | "alto";
                            probabilidad: number;
                            usuario: string | null;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putSistemaCalidadRiesgosById: {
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
                    descripcion?: string;
                    proceso_id?: number | null;
                    responsable_id?: number | null;
                    revisar?: string | null;
                    /** @enum {string} */
                    tipo: "riesgo" | "oportunidad";
                    titulo: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadRiesgosByIdEstado: {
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
                    accion: "cerrar" | "reabrir";
                    motivo: string;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSistemaCalidadRiesgosByIdValorar: {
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
                    impacto: number;
                    motivo: string;
                    probabilidad: number;
                    revisar?: string | null;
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
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSoporteSolicitudes: {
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
                        /** @enum {string} */
                        estado: "solicitado" | "autorizado" | "denegado" | "revocado";
                        hasta: string | null;
                        horas: number;
                        id: number;
                        motivo: string;
                        organizacion: string;
                        organizacion_id: number;
                        puede_resolver: boolean;
                        resuelto: string | null;
                        solicitado: string;
                        usuario: string;
                        usuario_id: number;
                        vigente: boolean;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSoporteSolicitudes: {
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
                    horas?: number;
                    motivo: string;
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
    postSoporteSolicitudesByIdResolver: {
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
                    decision: "autorizar" | "denegar" | "revocar";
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
                        estado: "solicitado" | "autorizado" | "denegado" | "revocado";
                        hasta: string | null;
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getSugerencias: {
        parameters: {
            query?: {
                estado?: "nueva" | "en_estudio" | "aceptada" | "rechazada" | "hecha";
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
                        activo_codigo: string | null;
                        activo_id: number | null;
                        activo_nombre: string | null;
                        anonima: boolean;
                        /** @description null si es anónima */
                        autor: string | null;
                        /** @description null si es anónima */
                        autor_id: number | null;
                        /** @enum {string} */
                        categoria: "seguridad" | "mejora" | "calidad" | "medio_ambiente" | "otra";
                        creado: string;
                        /** @enum {string} */
                        estado: "nueva" | "en_estudio" | "aceptada" | "rechazada" | "hecha";
                        id: number;
                        mia: boolean;
                        orden_id: number | null;
                        respondida: string | null;
                        respondida_por: string | null;
                        respuesta: string;
                        texto: string;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postSugerencias: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    activo_id?: number | null;
                    anonima?: boolean;
                    /** @enum {string} */
                    categoria?: "seguridad" | "mejora" | "calidad" | "medio_ambiente" | "otra";
                    texto: string;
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
    putSugerenciasById: {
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
                    estado?: "nueva" | "en_estudio" | "aceptada" | "rechazada" | "hecha";
                    respuesta?: string;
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
    postSugerenciasByIdOrden: {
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
                    activo_id?: number | null;
                    titulo?: string;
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
    getTareasAutomaticas: {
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
                        duracion_ms: number | null;
                        error: string;
                        /**
                         * @description interrumpida: empezó y no llegó a acabar; retrasada: hace más de dos horas que no se hace.
                         * @enum {string}
                         */
                        estado: "sin_ejecutar" | "en_curso" | "bien" | "error" | "interrumpida" | "retrasada";
                        fallos_seguidos: number;
                        hechas: number | null;
                        id: string;
                        nombre: string;
                        ultima: string | null;
                        ultima_buena: string | null;
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postTareasAutomaticasByTareaEjecutar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                tarea: string;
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
                        ok: boolean;
                    };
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
    getTurnos: {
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
                        cambios: {
                            dia: string;
                            id: number;
                            nota: string;
                            persona: string;
                            tramos: {
                                a: string;
                                de: string;
                            }[];
                            usuario_id: number;
                        }[];
                        guardias: {
                            desde: string;
                            hasta: string;
                            id: number;
                            persona: string;
                            /** @enum {string} */
                            tipo: "presencia" | "localizable";
                            usuario_id: number;
                        }[];
                        personas: {
                            desde: string | null;
                            horas_semana: number;
                            id: number;
                            nombre: string;
                            semana: number | null;
                            semana_ahora: number | null;
                            turno_id: number | null;
                        }[];
                        turnos: {
                            festivos: boolean;
                            id: number;
                            nombre: string;
                            pausa_min: number;
                            semanas: {
                                a: string;
                                de: string;
                            }[][][];
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postTurnos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    festivos?: boolean;
                    nombre: string;
                    pausa_min?: number;
                    semanas: {
                        a: string;
                        de: string;
                    }[][][];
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
                        id: number;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putTurnosById: {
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
                    festivos?: boolean;
                    nombre: string;
                    pausa_min?: number;
                    semanas: {
                        a: string;
                        de: string;
                    }[][][];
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
    deleteTurnosById: {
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
    postTurnosCambios: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    dia: string;
                    nota?: string;
                    tramos: {
                        a: string;
                        de: string;
                    }[];
                    usuario_id: number;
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
    deleteTurnosCambiosById: {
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
    postTurnosGuardias: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    desde: string;
                    hasta: string;
                    /** @enum {string} */
                    tipo: "presencia" | "localizable";
                    usuario_id: number;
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
    deleteTurnosGuardiasById: {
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
    getTurnosMio: {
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
                        dias: {
                            dia: string;
                            horas: number;
                            libres: number;
                            /** @enum {string|null} */
                            motivo: "no_esta" | "cerrado" | "libra" | null;
                            tramos: {
                                a: string;
                                de: string;
                            }[];
                        }[];
                        guardias: {
                            desde: string;
                            hasta: string;
                            /** @enum {string} */
                            tipo: "presencia" | "localizable";
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putTurnosPersonasById: {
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
                    desde: string;
                    semana?: number;
                    turno_id: number | null;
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
                    email_contacto?: string;
                    especialidad?: components["schemas"]["Especialidad"];
                    funciones?: string;
                    horas_semana?: number;
                    nombre: string;
                    notas?: string;
                    password: string;
                    puesto?: string;
                    responsable_id?: number | null;
                    rol: components["schemas"]["Rol"];
                    telefono?: string;
                    tipologia?: string;
                    /** @description Fin de acceso de la cuenta («AAAA-MM-DD» o «AAAA-MM-DD HH:MM», UTC) */
                    vigente_hasta?: string | null;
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
                    email_contacto?: string;
                    especialidad?: components["schemas"]["Especialidad"];
                    funciones?: string;
                    horas_semana?: number;
                    nombre?: string;
                    notas?: string;
                    /** @description Pasarla a otra organización de la rama en la que se trabaja */
                    organizacion_id?: number;
                    puesto?: string;
                    /** @description Fin de la relación con esta organización (no la principal) */
                    relacion_hasta?: string | null;
                    responsable_id?: number | null;
                    rol?: components["schemas"]["Rol"];
                    /** @description Un rol propio de la organización (su plantilla pasa a ser el rol), o null para quitarlo. */
                    rol_propio_id?: number | null;
                    telefono?: string;
                    tipologia?: string;
                    vigente_hasta?: string | null;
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
    getUsuariosByIdAccesos: {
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
                        activos: {
                            codigo: string;
                            id: number;
                            nombre: string;
                        }[];
                        habilitaciones: {
                            caduca: string | null;
                            nombre: string;
                            tipo: string;
                        }[];
                        permisos: {
                            concedido: boolean;
                            /** @description Hasta cuándo vale (UTC); null si no caduca */
                            hasta: string | null;
                            motivo: string;
                            permiso: components["schemas"]["Permiso"];
                            vigente: boolean;
                        }[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putUsuariosByIdActivos: {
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
                    activos: number[];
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
    postUsuariosByIdBaja: {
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
                    motivo: string;
                    reasignar_a?: number | null;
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
    postUsuariosByIdCerrarSesiones: {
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
                        cerradas: number;
                        ok: boolean;
                    };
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
    postUsuariosByIdEstado: {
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
                    estado: components["schemas"]["EstadoCuenta"];
                    motivo?: string;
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
                        estado: components["schemas"]["EstadoCuenta"];
                        ok: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    putUsuariosByIdHabilitaciones: {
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
                    habilitaciones: {
                        caduca?: string | null;
                        tipo: string;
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
    putUsuariosByIdPermisos: {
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
                    permisos: {
                        concedido: boolean;
                        /** @description Caducidad del permiso: AAAA-MM-DD (hasta el final del día, UTC) o AAAA-MM-DD HH:MM (UTC). Pide un motivo. */
                        hasta?: string | null;
                        motivo?: string;
                        permiso: components["schemas"]["Permiso"];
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
    postUsuariosByIdRelacionBaja: {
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
                    motivo: string;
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
    getUsuariosByIdRelaciones: {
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
                        baja: string | null;
                        desde: string;
                        /** @enum {string} */
                        estado: "activa" | "baja";
                        hasta: string | null;
                        motivo_baja: string;
                        organizacion: string;
                        organizacion_id: number;
                        /** @enum {integer} */
                        principal: 0 | 1;
                        rol: components["schemas"]["Rol"];
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postUsuariosByIdSegundoFactorRestablecer: {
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
                    motivo: string;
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
    getValoraciones: {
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
                        modelos: {
                            bien: number;
                            criterios: {
                                /** @enum {string} */
                                criterio: "entregas" | "material" | "incidencias" | "no_conformidades" | "plazos" | "repite";
                                peso: number;
                            }[];
                            mal: number;
                            meses: number;
                            minimo: number;
                            numero: number;
                            /** @enum {string} */
                            para: "material" | "servicio";
                        }[];
                        proveedores: {
                            cobertura: number;
                            codigo: string;
                            criterios: {
                                casos: number;
                                /** @enum {string} */
                                criterio: "entregas" | "material" | "incidencias" | "no_conformidades" | "plazos" | "repite";
                                peso: number;
                                valor: number | null;
                            }[];
                            hechas: {
                                /** @enum {string} */
                                estado: "propuesta" | "aprobada" | "descartada";
                                hasta: string;
                                id: number;
                                nota: number;
                                /** @enum {string} */
                                recomendacion: "mantener" | "condicionar" | "suspender" | "revisar";
                            }[];
                            homologacion_vigente: boolean;
                            nota: number | null;
                            /** @enum {string} */
                            para: "material" | "servicio";
                            proveedor: string;
                            proveedor_id: number;
                            /** @enum {string} */
                            sugerida: "mantener" | "condicionar" | "suspender" | "revisar";
                            /** @enum {string} */
                            tipo: "repuestos" | "servicio_tecnico" | "fabricante" | "subcontrata" | "otros";
                        }[];
                        puede: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postValoraciones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    condiciones?: string;
                    motivo?: string;
                    nota?: number | null;
                    /** @enum {string} */
                    para: "material" | "servicio";
                    plazo?: string | null;
                    proveedor_id: number;
                    /** @enum {string} */
                    recomendacion: "mantener" | "condicionar" | "suspender" | "revisar";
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
    postValoracionesByIdEstado: {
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
                    accion: "aprobar" | "descartar";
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
    getValoracionesDeById: {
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
                        calculada: number | null;
                        calculo: {
                            cobertura: number;
                            criterios: {
                                casos: number;
                                /** @enum {string} */
                                criterio: "entregas" | "material" | "incidencias" | "no_conformidades" | "plazos" | "repite";
                                peso: number;
                                valor: number | null;
                            }[];
                            modelo: {
                                bien: number;
                                criterios: {
                                    /** @enum {string} */
                                    criterio: "entregas" | "material" | "incidencias" | "no_conformidades" | "plazos" | "repite";
                                    peso: number;
                                }[];
                                mal: number;
                                meses: number;
                                minimo: number;
                                numero: number;
                                /** @enum {string} */
                                para: "material" | "servicio";
                            };
                            nota: number | null;
                        };
                        condiciones: string;
                        creado: string;
                        creado_por: string | null;
                        decidida: string | null;
                        decidida_por: string | null;
                        desde: string;
                        /** @enum {string} */
                        estado: "propuesta" | "aprobada" | "descartada";
                        hasta: string;
                        id: number;
                        motivo: string;
                        nota: number;
                        /** @enum {string} */
                        para: "material" | "servicio";
                        plazo: string | null;
                        proveedor_id: number;
                        puede_aprobar: boolean;
                        /** @enum {string} */
                        recomendacion: "mantener" | "condicionar" | "suspender" | "revisar";
                    }[];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postValoracionesModelos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    bien: number;
                    criterios: {
                        /** @enum {string} */
                        criterio: "entregas" | "material" | "incidencias" | "no_conformidades" | "plazos" | "repite";
                        peso: number;
                    }[];
                    mal: number;
                    meses: number;
                    minimo: number;
                    /** @enum {string} */
                    para: "material" | "servicio";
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
    getVersion: {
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
                        api: {
                            actual: number;
                            admitidas: number[];
                        };
                        conectores: {
                            clave: string;
                            nombre: string;
                            version: number;
                        }[];
                        esquema: {
                            desconocidas: string[];
                            esperadas: number;
                            /** @enum {string} */
                            estado: "al_dia" | "faltan" | "desconocidas" | "sin_registro";
                            faltan: string[];
                        } | null;
                        obsolescencias: {
                            desde: string;
                            metodo: string | null;
                            que: string;
                            retirada: string;
                            ruta: string | null;
                            sustituto: string;
                            /** @enum {string} */
                            tipo: "api" | "formato" | "configuracion" | "plantilla" | "conector";
                        }[];
                        /** @description Versión semántica de la plataforma */
                        plataforma: string;
                        publicaciones: {
                            cambios: string[];
                            fecha: string;
                            resumen: string;
                            /** @enum {string} */
                            tipo: "correctiva" | "seguridad" | "evolutiva" | "adaptativa" | "perfectiva" | "emergencia";
                            version: string;
                        }[];
                    };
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
    putYoPreferencias: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Preferencias"];
            };
        };
        responses: {
            /** @description Correcto */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Preferencias"];
                };
            };
            default: components["responses"]["Error"];
        };
    };
    getYoSegundoFactor: {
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
                        /** @description Los que quedan sin usar */
                        codigos_recuperacion: number;
                        desde: string | null;
                        estado: components["schemas"]["EstadoSegundoFactor"];
                        obligatorio: boolean;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    deleteYoSegundoFactor: {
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
    postYoSegundoFactorCodigos: {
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
                        codigos: string[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postYoSegundoFactorConfirmar: {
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
                        codigos: string[];
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postYoSegundoFactorPreparar: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Si ya hay segundo factor */
                    codigo?: string;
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
                    "application/json": {
                        /** @description Para escribirlo a mano en la aplicación */
                        secreto: string;
                        /** @description Para el código QR (otpauth://) */
                        uri: string;
                    };
                };
            };
            default: components["responses"]["Error"];
        };
    };
    postYoVerificar: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Con segundo factor */
                    codigo?: string;
                    /** @description Sin segundo factor */
                    password?: string;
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
