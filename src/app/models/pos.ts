export interface Producto {
  id?: string;
  nombre: string;
  precio: number;
  stock: number;
  codigoBarras?: string;
}

export interface ItemCarrito {
  producto: Producto;
  cantidad: number;
  subtotal: number;
}

export interface Cliente {
  id?: string;
  nombre: string;
  telefono?: string;
}

export interface Usuario {
  id?: string;
  nombre: string;
  correo: string;
  rol: 'administrador' | 'cajero';
}

export interface Venta {
  id?: string;
  fecha: any;
  items: ItemCarrito[];
  total: number;
  usuario: string;
  metodoPago: 'efectivo' | 'tarjeta' | 'credito';
  montoRecibido?: number;
  cambio?: number;
  referenciaTarjeta?: string;
  clienteNombre?: string;
  estadoCredito?: 'pendiente' | 'pagado';
}

export interface CorteTurno {
  id?: string;
  fechaCierre: any;
  usuario: string;
  totalEfectivo: number;
  totalTarjeta: number;
  totalCredito: number;
  totalVentas: number;
  cantidadVentas: number;
}