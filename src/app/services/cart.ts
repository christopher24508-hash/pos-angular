import { Injectable, inject } from '@angular/core';
import { Firestore, collection, onSnapshot, addDoc, doc, updateDoc } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { Producto, Venta, Usuario, Cliente, CorteTurno } from '../models/pos';

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private firestore = inject(Firestore);

  // --- PRODUCTOS ---
  getProductos(): Observable<Producto[]> {
    return new Observable<Producto[]>(observer => {
      const productosRef = collection(this.firestore, 'productos');
      return onSnapshot(productosRef, (snapshot) => {
        const productos = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Producto[];
        observer.next(productos);
      }, (error) => observer.error(error));
    });
  }

  async agregarProducto(producto: Producto): Promise<void> {
    const productosRef = collection(this.firestore, 'productos');
    await addDoc(productosRef, producto);
  }

  // --- USUARIOS ---
  getUsuarios(): Observable<Usuario[]> {
    return new Observable<Usuario[]>(observer => {
      const usuariosRef = collection(this.firestore, 'usuarios');
      return onSnapshot(usuariosRef, (snapshot) => {
        const usuarios = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Usuario[];
        observer.next(usuarios);
      }, (error) => observer.error(error));
    });
  }

  async agregarUsuario(usuario: Usuario): Promise<void> {
    const usuariosRef = collection(this.firestore, 'usuarios');
    await addDoc(usuariosRef, usuario);
  }

  // --- CLIENTES ---
  getClientes(): Observable<Cliente[]> {
    return new Observable<Cliente[]>(observer => {
      const clientesRef = collection(this.firestore, 'clientes');
      return onSnapshot(clientesRef, (snapshot) => {
        const clientes = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Cliente[];
        observer.next(clientes);
      }, (error) => observer.error(error));
    });
  }

  async agregarCliente(cliente: Cliente): Promise<Cliente> {
    const clientesRef = collection(this.firestore, 'clientes');
    const docRef = await addDoc(clientesRef, cliente);
    return { id: docRef.id, ...cliente };
  }

  // --- VENTAS & CRÉDITOS ---
  getVentas(): Observable<Venta[]> {
    return new Observable<Venta[]>(observer => {
      const ventasRef = collection(this.firestore, 'ventas');
      return onSnapshot(ventasRef, (snapshot) => {
        const ventas = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Venta[];
        observer.next(ventas);
      }, (error) => observer.error(error));
    });
  }

  async realizarVenta(venta: Venta): Promise<void> {
    // 1. Limpiar campos 'undefined' para evitar que Firebase Firestore los rechace
    const ventaLimpia: Record<string, any> = {
      fecha: venta.fecha,
      items: venta.items.map(item => ({
        producto: {
          id: item.producto.id || '',
          nombre: item.producto.nombre,
          precio: item.producto.precio,
          stock: item.producto.stock,
          codigoBarras: item.producto.codigoBarras || ''
        },
        cantidad: item.cantidad,
        subtotal: item.subtotal
      })),
      total: venta.total,
      usuario: venta.usuario,
      metodoPago: venta.metodoPago
    };

    if (venta.metodoPago === 'efectivo') {
      ventaLimpia['montoRecibido'] = venta.montoRecibido ?? venta.total;
      ventaLimpia['cambio'] = venta.cambio ?? 0;
    } else if (venta.metodoPago === 'tarjeta') {
      ventaLimpia['referenciaTarjeta'] = venta.referenciaTarjeta || 'Sin Ref';
    } else if (venta.metodoPago === 'credito') {
      ventaLimpia['clienteNombre'] = venta.clienteNombre || 'Cliente Anónimo';
      ventaLimpia['estadoCredito'] = venta.estadoCredito || 'pendiente';
    }

    // 2. Guardar la venta en Firebase
    const ventasRef = collection(this.firestore, 'ventas');
    await addDoc(ventasRef, ventaLimpia);

    // 3. Descontar stock de forma segura si el producto tiene ID en Firestore
    for (const item of venta.items) {
      if (item.producto && item.producto.id) {
        try {
          const prodRef = doc(this.firestore, `productos/${item.producto.id}`);
          const nuevoStock = Math.max(0, item.producto.stock - item.cantidad);
          await updateDoc(prodRef, { stock: nuevoStock });
        } catch (errStock) {
          console.warn('No se pudo actualizar el stock del producto:', item.producto.nombre, errStock);
        }
      }
    }
  }

  async liquidarCredito(ventaId: string): Promise<void> {
    const ventaRef = doc(this.firestore, `ventas/${ventaId}`);
    await updateDoc(ventaRef, { estadoCredito: 'pagado' });
  }

  // --- CORTES DE TURNO ---
  async registrarCorteTurno(corte: CorteTurno): Promise<void> {
    const cortesRef = collection(this.firestore, 'cortes');
    await addDoc(cortesRef, corte);
  }
}