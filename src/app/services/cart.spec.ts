import { Injectable, inject } from '@angular/core';
import { Firestore, collection, collectionData, addDoc, doc, updateDoc } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { Producto, ItemCarrito, Venta } from '../models/pos';

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private firestore = inject(Firestore);

  // Obtener la lista de productos en tiempo real desde Firebase
  getProductos(): Observable<Producto[]> {
    const productosRef = collection(this.firestore, 'productos');
    return collectionData(productosRef, { idField: 'id' }) as Observable<Producto[]>;
  }

  // Registrar una nueva venta y actualizar el stock de los productos
  async realizarVenta(items: ItemCarrito[], total: number): Promise<void> {
    const ventasRef = collection(this.firestore, 'ventas');
    const nuevaVenta: Venta = {
      fecha: new Date(),
      items,
      total
    };

    // Guardar la venta en la nube
    await addDoc(ventasRef, nuevaVenta);

    // Descontar el stock de cada producto en Firebase
    for (const item of items) {
      if (item.producto.id) {
        const prodRef = doc(this.firestore, `productos/${item.producto.id}`);
        const nuevoStock = item.producto.stock - item.cantidad;
        await updateDoc(prodRef, { stock: nuevoStock });
      }
    }
  }
}