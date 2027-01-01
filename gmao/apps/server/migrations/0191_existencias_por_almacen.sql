-- La lista de almacenes suma lo que hay en cada uno: sin este índice leía todas las existencias una vez por almacén.
CREATE INDEX existencias_almacen ON existencias (almacen_id);
