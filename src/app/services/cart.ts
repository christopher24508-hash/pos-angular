import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection,
  collectionData,
  addDoc,
  doc,
  updateDoc,
  increment
} from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import {
  Producto,
  Usuario,
  Cliente,
  Venta,
  CorteTurno,
  EntradaDinero,
  SalidaDinero
} from '../models/pos';

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private firestore = inject(Firestore);

  getProductos(): Observable<Producto[]> {
    const ref = collection(this.firestore, 'productos');
    return collectionData(ref, { idField: 'id' }) as Observable<Producto[]>;
  }

  async agregarProducto(producto: Producto): Promise<void> {
    const ref = collection(this.firestore, 'productos');
    await addDoc(ref, {
      nombre: producto.nombre,
      precio: Number(producto.precio) || 0,
      stock: Number(producto.stock) || 0,
      codigoBarras: producto.codigoBarras || ''
    });
  }

  getUsuarios(): Observable<Usuario[]> {
    const ref = collection(this.firestore, 'usuarios');
    return collectionData(ref, { idField: 'id' }) as Observable<Usuario[]>;
  }

  async agregarUsuario(usuario: Usuario): Promise<void> {
    const ref = collection(this.firestore, 'usuarios');
    await addDoc(ref, {
      nombre: usuario.nombre,
      correo: usuario.correo.toLowerCase().trim(),
      rol: usuario.rol
    });
  }

  getClientes(): Observable<Cliente[]> {
    const ref = collection(this.firestore, 'clientes');
    return collectionData(ref, { idField: 'id' }) as Observable<Cliente[]>;
  }

  async agregarCliente(cliente: Cliente): Promise<Cliente> {
    const ref = collection(this.firestore, 'clientes');
    const docRef = await addDoc(ref, {
      nombre: cliente.nombre,
      telefono: cliente.telefono || '',
      direccion: cliente.direccion || '',
      limiteCredito: Number(cliente.limiteCredito) || 0
    });
    return { id: docRef.id, ...cliente };
  }

  getVentas(): Observable<Venta[]> {
    const ref = collection(this.firestore, 'ventas');
    return collectionData(ref, { idField: 'id' }) as Observable<Venta[]>;
  }

  async realizarVenta(venta: Venta): Promise<string> {
    const ref = collection(this.firestore, 'ventas');
    const ventaLimpia: any = {
      fecha: venta.fecha,
      items: venta.items,
      total: Number(venta.total) || 0,
      saldoPendiente: venta.metodoPago === 'credito' ? Number(venta.total) || 0 : 0,
      usuario: venta.usuario,
      metodoPago: venta.metodoPago
    };

    if (venta.montoRecibido !== undefined) ventaLimpia.montoRecibido = venta.montoRecibido;
    if (venta.cambio !== undefined) ventaLimpia.cambio = venta.cambio;
    if (venta.referenciaTarjeta) ventaLimpia.referenciaTarjeta = venta.referenciaTarjeta;
    if (venta.clienteNombre) ventaLimpia.clienteNombre = venta.clienteNombre;
    if (venta.estadoCredito) ventaLimpia.estadoCredito = venta.estadoCredito;

    const docRef = await addDoc(ref, ventaLimpia);

    for (const item of venta.items) {
      if (item.producto.id) {
        const prodRef = doc(this.firestore, `productos/${item.producto.id}`);
        await updateDoc(prodRef, {
          stock: increment(-item.cantidad)
        });
      }
    }

    return docRef.id;
  }

  async registrarAbonoCredito(ventaId: string, nuevoSaldo: number): Promise<void> {
    const ventaRef = doc(this.firestore, `ventas/${ventaId}`);
    await updateDoc(ventaRef, {
      saldoPendiente: nuevoSaldo,
      estadoCredito: nuevoSaldo <= 0 ? 'pagado' : 'pendiente'
    });
  }

  async liquidarCredito(ventaId: string): Promise<void> {
    const ventaRef = doc(this.firestore, `ventas/${ventaId}`);
    await updateDoc(ventaRef, {
      saldoPendiente: 0,
      estadoCredito: 'pagado'
    });
  }

  getEntradas(): Observable<EntradaDinero[]> {
    const ref = collection(this.firestore, 'entradas');
    return collectionData(ref, { idField: 'id' }) as Observable<EntradaDinero[]>;
  }

  async registrarEntradaDinero(entrada: EntradaDinero): Promise<void> {
    const ref = collection(this.firestore, 'entradas');
    await addDoc(ref, entrada);
  }

  getSalidas(): Observable<SalidaDinero[]> {
    const ref = collection(this.firestore, 'salidas');
    return collectionData(ref, { idField: 'id' }) as Observable<SalidaDinero[]>;
  }

  async registrarSalidaDinero(salida: SalidaDinero): Promise<void> {
    const ref = collection(this.firestore, 'salidas');
    await addDoc(ref, salida);
  }

  async registrarCorteTurno(corte: CorteTurno): Promise<void> {
    const ref = collection(this.firestore, 'cortes');
    await addDoc(ref, corte);
  }
}