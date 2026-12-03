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

export interface Usuario {
  id?: string;
  nombre: string;
  correo: string;
  rol: 'administrador' | 'cajero';
}

export interface Cliente {
  id?: string;
  nombre: string;
  telefono?: string;
  direccion?: string;
  limiteCredito?: number;
}

export interface Venta {
  id?: string;
  fecha: any;
  items: ItemCarrito[];
  total: number;
  saldoPendiente?: number;
  usuario: string;
  metodoPago: 'efectivo' | 'tarjeta' | 'credito';
  montoRecibido?: number;
  cambio?: number;
  referenciaTarjeta?: string;
  clienteNombre?: string;
  estadoCredito?: 'pendiente' | 'pagado';
}

export interface EntradaDinero {
  id?: string;
  fecha: any;
  monto: number;
  motivo: string;
  usuario: string;
}

export interface SalidaDinero {
  id?: string;
  fecha: any;
  monto: number;
  motivo: string;
  usuario: string;
}

export interface CorteTurno {
  id?: string;
  fechaCierre: any;
  usuario: string;
  totalEfectivo: number;
  totalTarjeta: number;
  totalCredito: number;
  totalEntradas: number;
  totalSalidas: number;
  totalVentas: number;
  cantidadVentas: number;
}