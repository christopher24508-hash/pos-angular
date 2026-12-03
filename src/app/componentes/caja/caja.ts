import { Component, inject, OnInit, OnDestroy, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { CartService } from '../../services/cart';
import { Producto, ItemCarrito, Usuario, Cliente, Venta, CorteTurno } from '../../models/pos';

@Component({
  selector: 'app-caja',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './caja.html',
  styleUrl: './caja.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Caja implements OnInit, OnDestroy {
  private cartService = inject(CartService);
  private cdr = inject(ChangeDetectorRef);
  private subs = new Subscription();

  readonly CORREO_ADMIN_AUTORIZADO = 'angel24515@cbtis75.edu.mx';

  vistaActual: 'caja' | 'creditos' | 'corte' = 'caja';

  listaUsuarios: Usuario[] = [];
  usuarioLogueado: Usuario | null = null;
  usuarioPendienteVerificar: Usuario | null = null;
  correoIngresado: string = '';
  codigoGenerado: string = '';
  codigoIngresado: string = '';
  codigoEnviado: boolean = false;
  enviandoCodigo: boolean = false;

  listaClientes: Cliente[] = [];
  clienteSeleccionadoNombre: string = '';
  nuevoClienteNombre: string = '';
  listaVentasCredito: Venta[] = [];
  todasLasVentas: Venta[] = [];
  ventasTurnoActual: Venta[] = [];

  mostrarModalCobro: boolean = false;
  mostrarModalProducto: boolean = false;
  mostrarModalUsuario: boolean = false;

  ventaSeleccionada: Venta | null = null;

  resumenCorte: CorteTurno = {
    fechaCierre: new Date(),
    usuario: '',
    totalEfectivo: 0,
    totalTarjeta: 0,
    totalCredito: 0,
    totalVentas: 0,
    cantidadVentas: 0
  };

  metodoPago: 'efectivo' | 'tarjeta' | 'credito' = 'efectivo';
  montoRecibido: number = 0;
  cambioCalculado: number = 0;
  referenciaTarjeta: string = '';

  nuevoProducto: Producto = { nombre: '', precio: 0, stock: 0, codigoBarras: '' };
  nuevoUsuario: Usuario = { nombre: '', correo: '', rol: 'cajero' };

  productos: Producto[] = [];
  productosFiltrados: Producto[] = [];
  carrito: ItemCarrito[] = [];
  total: number = 0;
  busqueda: string = '';

  ngOnInit(): void {
    this.subs.add(
      this.cartService.getProductos().subscribe(data => {
        this.productos = data || [];
        this.filtrarProductos();
        this.cdr.markForCheck();
      })
    );

    this.subs.add(
      this.cartService.getUsuarios().subscribe(data => {
        this.listaUsuarios = data || [];
        const existeAdmin = this.listaUsuarios.some(
          u => u.correo?.toLowerCase().trim() === this.CORREO_ADMIN_AUTORIZADO
        );
        if (!existeAdmin) {
          this.cartService.agregarUsuario({
            nombre: 'Angel (Admin)',
            correo: this.CORREO_ADMIN_AUTORIZADO,
            rol: 'administrador'
          });
        }
        this.cdr.markForCheck();
      })
    );

    this.subs.add(
      this.cartService.getClientes().subscribe(data => {
        this.listaClientes = data || [];
        this.cdr.markForCheck();
      })
    );

    this.subs.add(
      this.cartService.getVentas().subscribe(data => {
        this.todasLasVentas = data || [];
        if (this.vistaActual === 'creditos') {
          this.listaVentasCredito = this.todasLasVentas.filter(v => v.metodoPago === 'credito');
        }
        if (this.vistaActual === 'corte') {
          this.calcularCorteTurno();
        }
        this.cdr.markForCheck();
      })
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  cambiarVista(vista: 'caja' | 'creditos' | 'corte'): void {
    this.vistaActual = vista;
    if (vista === 'creditos') {
      this.listaVentasCredito = this.todasLasVentas.filter(v => v.metodoPago === 'credito');
    } else if (vista === 'corte') {
      this.calcularCorteTurno();
    }
    this.cdr.markForCheck();
  }

  async enviarCodigoAcceso(): Promise<void> {
    if (this.enviandoCodigo) return;

    const correoLimpio = this.correoIngresado.toLowerCase().trim();
    if (!correoLimpio) {
      alert('Ingresa tu correo electrónico registrado.');
      return;
    }

    const userObj = this.listaUsuarios.find(
      u => u.correo?.toLowerCase().trim() === correoLimpio
    );

    if (!userObj) {
      alert('No existe ningún usuario registrado con ese correo.');
      return;
    }

    if (userObj.rol === 'administrador' && correoLimpio !== this.CORREO_ADMIN_AUTORIZADO) {
      alert('Acceso denegado: este correo no está autorizado como administrador.');
      return;
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    this.enviandoCodigo = true;
    this.cdr.markForCheck();

    try {
      const response = await fetch('http://localhost:3000/api/enviar-codigo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correo: correoLimpio,
          nombre: userObj.nombre,
          codigo: otp
        })
      });

      if (!response.ok) {
        throw new Error('Error en servidor local de correo');
      }

      this.codigoGenerado = otp;
      this.usuarioPendienteVerificar = userObj;
      sessionStorage.setItem('marcatech_otp', otp);
      sessionStorage.setItem('marcatech_user', JSON.stringify(userObj));

      this.codigoEnviado = true;
      this.codigoIngresado = '';
      alert(`¡Código enviado a ${correoLimpio}! Revisa el último correo en tu celular.`);
    } catch (error) {
      console.error(error);
      this.codigoGenerado = otp;
      this.usuarioPendienteVerificar = userObj;
      sessionStorage.setItem('marcatech_otp', otp);
      sessionStorage.setItem('marcatech_user', JSON.stringify(userObj));

      this.codigoEnviado = true;
      this.codigoIngresado = '';
      alert(`No se pudo enviar por Gmail (revisa server.js). Código de respaldo: ${otp}`);
    } finally {
      this.enviandoCodigo = false;
      this.cdr.markForCheck();
    }
  }

  verificarCodigo(): void {
    const codigoLimpio = String(this.codigoIngresado || '').replace(/\s+/g, '');

    if (!codigoLimpio) {
      alert('Ingresa el código de 6 dígitos que llegó a tu correo.');
      return;
    }

    const otpGuardado = this.codigoGenerado || sessionStorage.getItem('marcatech_otp') || '';
    const userGuardadoStr = sessionStorage.getItem('marcatech_user');
    const usuarioFinal = this.usuarioPendienteVerificar || (userGuardadoStr ? JSON.parse(userGuardadoStr) : null);

    if (codigoLimpio === otpGuardado && usuarioFinal) {
      this.usuarioLogueado = usuarioFinal;
      this.usuarioPendienteVerificar = null;
      this.codigoEnviado = false;
      this.codigoGenerado = '';
      this.codigoIngresado = '';
      sessionStorage.removeItem('marcatech_otp');
      sessionStorage.removeItem('marcatech_user');
      this.cdr.markForCheck();
    } else {
      alert('Código incorrecto. Asegúrate de usar el último correo recibido o dale a "Cambiar correo o reenviar".');
    }
  }

  cancelarVerificacion(): void {
    this.codigoEnviado = false;
    this.codigoGenerado = '';
    this.codigoIngresado = '';
    this.usuarioPendienteVerificar = null;
    sessionStorage.removeItem('marcatech_otp');
    sessionStorage.removeItem('marcatech_user');
    this.cdr.markForCheck();
  }

  cerrarSesion(): void {
    this.usuarioLogueado = null;
    this.codigoEnviado = false;
    this.codigoGenerado = '';
    this.codigoIngresado = '';
    sessionStorage.removeItem('marcatech_otp');
    sessionStorage.removeItem('marcatech_user');
    this.carrito = [];
    this.total = 0;
    this.vistaActual = 'caja';
    this.cdr.markForCheck();
  }

  filtrarProductos(): void {
    const termino = this.busqueda ? this.busqueda.toLowerCase().trim() : '';
    if (!termino) {
      this.productosFiltrados = this.productos;
      this.cdr.markForCheck();
      return;
    }

    const coincidenciaExactaCodigo = this.productos.find(
      p => p.codigoBarras && String(p.codigoBarras).toLowerCase().trim() === termino
    );

    if (coincidenciaExactaCodigo) {
      this.agregarAlCarrito(coincidenciaExactaCodigo);
      this.busqueda = '';
      this.productosFiltrados = this.productos;
      this.cdr.markForCheck();
      return;
    }

    this.productosFiltrados = this.productos.filter(p => {
      const nombreMatch = p.nombre ? p.nombre.toLowerCase().includes(termino) : false;
      const codigoMatch = p.codigoBarras ? String(p.codigoBarras).toLowerCase().includes(termino) : false;
      return nombreMatch || codigoMatch;
    });
    this.cdr.markForCheck();
  }

  agregarPrimerResultado(): void {
    if (this.productosFiltrados.length === 1) {
      this.agregarAlCarrito(this.productosFiltrados[0]);
      this.busqueda = '';
      this.filtrarProductos();
    }
  }

  agregarAlCarrito(producto: Producto): void {
    const stockDisponible = Number(producto.stock) || 0;
    const precioUnitario = Number(producto.precio) || 0;

    if (stockDisponible <= 0) {
      alert('Este producto está agotado.');
      return;
    }

    const indexExistente = this.carrito.findIndex(item =>
      producto.id ? item.producto.id === producto.id : item.producto.nombre === producto.nombre
    );

    if (indexExistente !== -1) {
      const actual = this.carrito[indexExistente];
      if (actual.cantidad < stockDisponible) {
        const copia = [...this.carrito];
        copia[indexExistente] = {
          ...actual,
          cantidad: actual.cantidad + 1,
          subtotal: (actual.cantidad + 1) * precioUnitario
        };
        this.carrito = copia;
      } else {
        alert('Stock máximo alcanzado');
        return;
      }
    } else {
      this.carrito = [
        ...this.carrito,
        { producto, cantidad: 1, subtotal: precioUnitario }
      ];
    }

    this.calcularTotal();
    this.cdr.markForCheck();
  }

  eliminarDelCarrito(index: number): void {
    this.carrito = this.carrito.filter((_, i) => i !== index);
    this.calcularTotal();
    this.cdr.markForCheck();
  }

  calcularTotal(): void {
    this.total = this.carrito.reduce((acc, item) => acc + item.subtotal, 0);
  }

  abrirModalCobro(): void {
    if (this.carrito.length === 0) return;
    this.metodoPago = 'efectivo';
    this.montoRecibido = this.total;
    this.calcularCambio();
    this.referenciaTarjeta = '';
    this.clienteSeleccionadoNombre = '';
    this.nuevoClienteNombre = '';
    this.mostrarModalCobro = true;
    this.cdr.markForCheck();
  }

  calcularCambio(): void {
    this.cambioCalculado = Math.max(0, this.montoRecibido - this.total);
    this.cdr.markForCheck();
  }

  async procesarCobro(): Promise<void> {
    if (!this.usuarioLogueado) return;

    let clienteFinal = this.clienteSeleccionadoNombre;

    if (this.metodoPago === 'efectivo' && this.montoRecibido < this.total) {
      alert('El monto recibido es inferior al total.');
      return;
    }

    if (this.metodoPago === 'tarjeta' && !this.referenciaTarjeta.trim()) {
      alert('Ingresa la referencia de la tarjeta.');
      return;
    }

    if (this.metodoPago === 'credito') {
      if (this.nuevoClienteNombre.trim()) {
        const clienteCreado = await this.cartService.agregarCliente({ nombre: this.nuevoClienteNombre.trim() });
        clienteFinal = clienteCreado.nombre;
      }

      if (!clienteFinal) {
        alert('Selecciona o ingresa un cliente para asignar el crédito.');
        return;
      }
    }

    const nuevaVenta: Venta = {
      fecha: new Date(),
      items: [...this.carrito],
      total: this.total,
      usuario: this.usuarioLogueado.nombre,
      metodoPago: this.metodoPago,
      montoRecibido: this.metodoPago === 'efectivo' ? this.montoRecibido : undefined,
      cambio: this.metodoPago === 'efectivo' ? this.cambioCalculado : undefined,
      referenciaTarjeta: this.metodoPago === 'tarjeta' ? this.referenciaTarjeta : undefined,
      clienteNombre: this.metodoPago === 'credito' ? clienteFinal : undefined,
      estadoCredito: this.metodoPago === 'credito' ? 'pendiente' : undefined
    };

    try {
      await this.cartService.realizarVenta(nuevaVenta);
      this.mostrarModalCobro = false;
      this.carrito = [];
      this.total = 0;
      this.cdr.markForCheck();

      const deseaImprimir = confirm('✅ ¡Venta cobrada con éxito!\n\n¿Deseas imprimir el ticket?');
      if (deseaImprimir) {
        this.exportarTicketPDF(nuevaVenta);
      }
    } catch (e) {
      console.error(e);
      alert('Ocurrió un error al registrar la venta.');
    }
  }

  calcularCorteTurno(): void {
    if (!this.usuarioLogueado) return;

    this.ventasTurnoActual = this.todasLasVentas.filter(v => v.usuario === this.usuarioLogueado?.nombre);

    let ef = 0;
    let tj = 0;
    let cr = 0;

    for (const v of this.ventasTurnoActual) {
      if (v.metodoPago === 'efectivo') ef += v.total;
      else if (v.metodoPago === 'tarjeta') tj += v.total;
      else if (v.metodoPago === 'credito') cr += v.total;
    }

    this.resumenCorte = {
      fechaCierre: new Date(),
      usuario: this.usuarioLogueado.nombre,
      totalEfectivo: ef,
      totalTarjeta: tj,
      totalCredito: cr,
      totalVentas: ef + tj,
      cantidadVentas: this.ventasTurnoActual.length
    };
    this.cdr.markForCheck();
  }

  verDetalleVenta(venta: Venta): void {
    this.ventaSeleccionada = venta;
    this.cdr.markForCheck();
  }

  cerrarDetalleVenta(): void {
    this.ventaSeleccionada = null;
    this.cdr.markForCheck();
  }

  exportarTicketPDF(venta?: Venta): void {
    const esTicketActivo = !venta;
    const itemsAImprimir = esTicketActivo ? this.carrito : venta!.items;
    const totalAImprimir = esTicketActivo ? this.total : venta!.total;
    const cajero = esTicketActivo
      ? (this.usuarioLogueado?.nombre || 'Cajero')
      : venta!.usuario;

    const rawFecha: any = venta?.fecha;
    const fecha = esTicketActivo
      ? new Date().toLocaleString('es-MX')
      : new Date(rawFecha?.seconds ? rawFecha.seconds * 1000 : rawFecha).toLocaleString('es-MX');

    const metodo = esTicketActivo ? 'Ticket en curso / Cotización' : venta!.metodoPago.toUpperCase();

    if (itemsAImprimir.length === 0) {
      alert('No hay productos en el ticket para exportar.');
      return;
    }

    const filasHTML = itemsAImprimir.map(item => `
      <tr>
        <td style="padding: 6px 0;">${item.cantidad}x ${item.producto.nombre}</td>
        <td style="text-align: right; padding: 6px 0;">$${Number(item.producto.precio).toFixed(2)}</td>
        <td style="text-align: right; padding: 6px 0; font-weight: bold;">$${Number(item.subtotal).toFixed(2)}</td>
      </tr>
    `).join('');

    const ventanaPDF = window.open('', '_blank', 'width=420,height=650');
    if (!ventanaPDF) {
      alert('Permite las ventanas emergentes en tu navegador para imprimir o guardar el ticket.');
      return;
    }

    ventanaPDF.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Ticket_marcatech_${Date.now()}</title>
        <style>
          body {
            font-family: 'Courier New', Courier, monospace;
            width: 300px;
            margin: 20px auto;
            color: #0f172a;
            font-size: 13px;
          }
          .header { text-align: center; border-bottom: 1px dashed #334155; padding-bottom: 10px; margin-bottom: 10px; }
          .header h2 { margin: 0; font-size: 20px; }
          .info { font-size: 12px; margin-bottom: 10px; border-bottom: 1px dashed #334155; padding-bottom: 8px; }
          table { width: 100%; border-collapse: collapse; }
          th { text-align: left; border-bottom: 1px solid #334155; padding-bottom: 4px; font-size: 12px; }
          .total-box { border-top: 1px dashed #334155; margin-top: 10px; padding-top: 10px; text-align: right; font-size: 16px; font-weight: bold; }
          .footer { text-align: center; margin-top: 20px; font-size: 11px; color: #475569; }
          @media print {
            body { margin: 0; width: 100%; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>🛒 marcatech POS</h2>
          <div>Comprobante de Venta</div>
        </div>
        <div class="info">
          <div><strong>Fecha:</strong> ${fecha}</div>
          <div><strong>Atendió:</strong> ${cajero}</div>
          <div><strong>Pago:</strong> ${metodo}</div>
          ${venta?.clienteNombre ? `<div><strong>Cliente:</strong> ${venta.clienteNombre}</div>` : ''}
          ${venta?.referenciaTarjeta ? `<div><strong>Ref. Tarjeta:</strong> ${venta.referenciaTarjeta}</div>` : ''}
        </div>
        <table>
          <thead>
            <tr>
              <th>Cant / Producto</th>
              <th style="text-align:right;">P.U.</th>
              <th style="text-align:right;">Importe</th>
            </tr>
          </thead>
          <tbody>
            ${filasHTML}
          </tbody>
        </table>
        <div class="total-box">
          TOTAL: $${Number(totalAImprimir).toFixed(2)}
        </div>
        ${venta?.metodoPago === 'efectivo' && venta?.montoRecibido !== undefined ? `
          <div style="text-align:right; font-size:12px; margin-top:4px;">
            Recibido: $${Number(venta.montoRecibido).toFixed(2)} | Cambio: $${Number(venta.cambio || 0).toFixed(2)}
          </div>
        ` : ''}
        <div class="footer">
          ¡Gracias por su compra!<br>
          Sistema Punto de Venta marcatech
        </div>
        <script>
          window.onload = function() {
            window.print();
          };
        </script>
      </body>
      </html>
    `);
    ventanaPDF.document.close();
  }

  async finalizarTurnoYSalir(): Promise<void> {
    if (confirm(`¿Confirmas realizar el corte de caja para ${this.resumenCorte.usuario}? Dinero en caja: $${this.resumenCorte.totalVentas}`)) {
      try {
        await this.cartService.registrarCorteTurno(this.resumenCorte);
        alert('Corte de turno registrado correctamente.');
        this.cerrarSesion();
      } catch (e) {
        console.error(e);
        alert('Error al guardar el corte de turno.');
      }
    }
  }

  async abonarCredito(venta: Venta): Promise<void> {
    if (venta.id && confirm(`¿Marcar como PAGADO el crédito de ${venta.clienteNombre} por $${venta.total}?`)) {
      await this.cartService.liquidarCredito(venta.id);
      this.listaVentasCredito = this.todasLasVentas.filter(v => v.metodoPago === 'credito');
      this.cdr.markForCheck();
      alert('¡Deuda marcada como pagada!');
    }
  }

  async guardarNuevoUsuario(): Promise<void> {
    const nombreLimpio = this.nuevoUsuario.nombre.trim();
    const correoLimpio = this.nuevoUsuario.correo.toLowerCase().trim();

    if (!nombreLimpio || !correoLimpio) {
      alert('Completa el nombre y el correo electrónico del cajero.');
      return;
    }

    const regexUnSoloCorreo = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
    if (!regexUnSoloCorreo.test(correoLimpio)) {
      alert('Ingresa únicamente un correo electrónico válido (sin espacios ni múltiples correos).');
      return;
    }

    if (correoLimpio === this.CORREO_ADMIN_AUTORIZADO) {
      alert('Este correo está reservado exclusivamente para el Administrador principal.');
      return;
    }

    const correoDuplicado = this.listaUsuarios.some(
      u => u.correo?.toLowerCase().trim() === correoLimpio
    );
    if (correoDuplicado) {
      alert('Este correo electrónico ya está asignado a otro usuario.');
      return;
    }

    await this.cartService.agregarUsuario({
      nombre: nombreLimpio,
      correo: correoLimpio,
      rol: 'cajero'
    });

    alert(`Cajero ${nombreLimpio} creado correctamente. Iniciará sesión con código enviado a ${correoLimpio}.`);
    this.mostrarModalUsuario = false;
    this.nuevoUsuario = { nombre: '', correo: '', rol: 'cajero' };
    this.cdr.markForCheck();
  }

  async guardarNuevoProducto(): Promise<void> {
    if (!this.nuevoProducto.nombre || this.nuevoProducto.precio <= 0) return;
    await this.cartService.agregarProducto(this.nuevoProducto);
    this.mostrarModalProducto = false;
    this.nuevoProducto = { nombre: '', precio: 0, stock: 0, codigoBarras: '' };
    this.cdr.markForCheck();
  }
}