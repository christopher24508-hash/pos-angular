import { Component, inject, OnInit, OnDestroy, ChangeDetectorRef, ChangeDetectionStrategy, ViewChild, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Firestore, collection, getDocs } from '@angular/fire/firestore';
import { CartService } from '../../services/cart';
import { Producto, ItemCarrito, Usuario, Cliente, Venta, CorteTurno, EntradaDinero, SalidaDinero } from '../../models/pos';

declare var emailjs: any;

@Component({
  selector: 'app-caja',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './caja.html',
  styleUrl: './caja.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Caja implements OnInit, OnDestroy {
  @ViewChild('buscadorInput') buscadorInput!: ElementRef<HTMLInputElement>;

  private cartService = inject(CartService);
  private firestore = inject(Firestore);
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

  todasLasEntradas: EntradaDinero[] = [];
  entradasTurnoActual: EntradaDinero[] = [];
  mostrarModalEntrada: boolean = false;
  nuevaEntrada: { monto: number; motivo: string } = { monto: 0, motivo: '' };

  todasLasSalidas: SalidaDinero[] = [];
  salidasTurnoActual: SalidaDinero[] = [];
  mostrarModalSalida: boolean = false;
  nuevaSalida: { monto: number; motivo: string } = { monto: 0, motivo: '' };

  mostrarModalCobro: boolean = false;
  mostrarModalProducto: boolean = false;
  mostrarModalUsuario: boolean = false;
  mostrarModalCliente: boolean = false;

  ventaSeleccionada: Venta | null = null;

  resumenCorte: CorteTurno = {
    fechaCierre: new Date(),
    usuario: '',
    totalEfectivo: 0,
    totalTarjeta: 0,
    totalCredito: 0,
    totalEntradas: 0,
    totalSalidas: 0,
    totalVentas: 0,
    cantidadVentas: 0
  };

  metodoPago: 'efectivo' | 'tarjeta' | 'credito' = 'efectivo';
  montoRecibido: number = 0;
  cambioCalculado: number = 0;
  referenciaTarjeta: string = '';

  nuevoProducto: Producto = { nombre: '', precio: 0, stock: 0, codigoBarras: '' };
  nuevoUsuario: Usuario = { nombre: '', correo: '', rol: 'cajero' };
  nuevoCliente: Cliente = { nombre: '', telefono: '', direccion: '', limiteCredito: 0 };

  productos: Producto[] = [];
  productosFiltrados: Producto[] = [];
  carrito: ItemCarrito[] = [];
  total: number = 0;
  busqueda: string = '';

  enfocarBuscador(): void {
    setTimeout(() => {
      if (
        this.usuarioLogueado &&
        this.vistaActual === 'caja' &&
        !this.mostrarModalCobro &&
        !this.mostrarModalProducto &&
        !this.mostrarModalUsuario &&
        !this.mostrarModalCliente &&
        !this.mostrarModalEntrada &&
        !this.mostrarModalSalida &&
        !this.ventaSeleccionada
      ) {
        this.buscadorInput?.nativeElement?.focus();
      }
    }, 50);
  }

  @HostListener('document:click', ['$event'])
  mantenerFocoEnBuscador(event: MouseEvent): void {
    const tag = (event.target as HTMLElement)?.tagName;
    if (!['INPUT', 'BUTTON', 'SELECT', 'TEXTAREA'].includes(tag)) {
      this.enfocarBuscador();
    }
  }

  private mapearProducto(p: any, idFallback?: string): Producto {
    return {
      id: p.id || idFallback,
      nombre: p.nombre || p.Nombre || p.producto || 'Sin nombre',
      precio: Number(p.precio ?? p.Precio ?? 0),
      stock: Number(p.stock ?? p.Stock ?? p.existencia ?? 0),
      codigoBarras: String(p.codigoBarras || p.CodigoBarras || p.codigo || p.Codigo || '')
    };
  }

  async cargarProductosDirecto(): Promise<void> {
    try {
      const snap = await getDocs(collection(this.firestore, 'productos'));
      if (!snap.empty) {
        this.productos = snap.docs.map(d => this.mapearProducto(d.data(), d.id));
        this.filtrarProductos();
        this.cdr.markForCheck();
      }
    } catch (e) {
      console.error('Error cargando productos directamente:', e);
    }
  }

  async cargarClientesYVentasDirecto(): Promise<void> {
    try {
      const [snapClientes, snapVentas] = await Promise.all([
        getDocs(collection(this.firestore, 'clientes')),
        getDocs(collection(this.firestore, 'ventas'))
      ]);

      if (!snapClientes.empty) {
        this.listaClientes = snapClientes.docs.map(d => ({
          id: d.id,
          ...(d.data() as Cliente)
        }));
      }

      if (!snapVentas.empty) {
        this.todasLasVentas = snapVentas.docs.map(d => {
          const v: any = d.data();
          return {
            id: d.id,
            ...v,
            saldoPendiente: v.saldoPendiente !== undefined ? Number(v.saldoPendiente) : Number(v.total || 0)
          } as Venta;
        });
        this.listaVentasCredito = this.todasLasVentas.filter(v => v.metodoPago === 'credito');
        this.calcularCorteTurno();
      }
      this.cdr.markForCheck();
    } catch (e) {
      console.error('Error cargando clientes/ventas directamente:', e);
    }
  }

  ngOnInit(): void {
    this.cargarProductosDirecto();
    this.cargarClientesYVentasDirecto();

    this.subs.add(
      this.cartService.getProductos().subscribe(data => {
        if (data && data.length > 0) {
          this.productos = data.map((p: any) => this.mapearProducto(p));
          this.filtrarProductos();
          this.cdr.markForCheck();
        }
      })
    );

    this.subs.add(
      this.cartService.getUsuarios().subscribe(data => {
        this.listaUsuarios = data || [];
        const existeAdmin = this.listaUsuarios.some((u: any) => {
          const correoDoc = (u.correo || u.email || u.Correo || u.Email || '').toLowerCase().trim();
          return correoDoc === this.CORREO_ADMIN_AUTORIZADO;
        });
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
        if (data && data.length > 0) {
          this.listaClientes = data;
          this.cdr.markForCheck();
        }
      })
    );

    this.subs.add(
      this.cartService.getVentas().subscribe(data => {
        if (data && data.length > 0) {
          this.todasLasVentas = data.map((v: any) => ({
            ...v,
            saldoPendiente: v.saldoPendiente !== undefined ? Number(v.saldoPendiente) : Number(v.total || 0)
          }));
          this.listaVentasCredito = this.todasLasVentas.filter(v => v.metodoPago === 'credito');
          this.calcularCorteTurno();
          this.cdr.markForCheck();
        }
      })
    );

    this.subs.add(
      this.cartService.getEntradas().subscribe(data => {
        this.todasLasEntradas = data || [];
        if (this.vistaActual === 'corte') {
          this.calcularCorteTurno();
        }
        this.cdr.markForCheck();
      })
    );

    this.subs.add(
      this.cartService.getSalidas().subscribe(data => {
        this.todasLasSalidas = data || [];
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
    } else if (vista === 'caja') {
      this.enfocarBuscador();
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

    this.enviandoCodigo = true;
    this.cdr.markForCheck();

    try {
      let userObj: any = this.listaUsuarios.find((u: any) => {
        const correoDoc = (u.correo || u.email || u.Correo || u.Email || '').toLowerCase().trim();
        return correoDoc === correoLimpio;
      });

      if (!userObj) {
        const snap = await getDocs(collection(this.firestore, 'usuarios'));
        snap.forEach(docSnap => {
          const data: any = docSnap.data();
          const correoDoc = (data.correo || data.email || data.Correo || data.Email || '').toLowerCase().trim();
          if (correoDoc === correoLimpio) {
            userObj = { id: docSnap.id, ...data };
          }
        });
      }

      if (!userObj && correoLimpio === this.CORREO_ADMIN_AUTORIZADO) {
        userObj = {
          nombre: 'Angel (Admin)',
          correo: this.CORREO_ADMIN_AUTORIZADO,
          rol: 'administrador'
        };
      }

      if (!userObj) {
        alert('No existe ningún usuario registrado con ese correo en Firestore.');
        return;
      }

      const usuarioNormalizado: Usuario = {
        id: userObj.id,
        nombre: userObj.nombre || 'Usuario',
        correo: (userObj.correo || userObj.email || userObj.Correo || userObj.Email || correoLimpio).toLowerCase().trim(),
        rol: (userObj.rol || 'cajero').toLowerCase().trim() as 'administrador' | 'cajero'
      };

      if (usuarioNormalizado.rol === 'administrador' && correoLimpio !== this.CORREO_ADMIN_AUTORIZADO) {
        alert('Acceso denegado: este correo no está autorizado como administrador.');
        return;
      }

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiraEn = new Date(Date.now() + 15 * 60000).toLocaleTimeString('es-MX', {
        hour: '2-digit',
        minute: '2-digit'
      });

      try {
        await emailjs.send('service_nz9llcm', 'template_m1bno1o', {
          to_email: correoLimpio,
          passcode: otp,
          time: expiraEn
        });

        this.codigoGenerado = otp;
        this.usuarioPendienteVerificar = usuarioNormalizado;
        sessionStorage.setItem('marcatech_otp', otp);
        sessionStorage.setItem('marcatech_user', JSON.stringify(usuarioNormalizado));

        this.codigoEnviado = true;
        this.codigoIngresado = '';
        alert(`¡Código enviado a ${correoLimpio}! Revisa el último correo en tu celular.`);
      } catch (error) {
        console.error(error);
        alert('No se pudo enviar el correo de verificación. Revisa tu conexión o inténtalo de nuevo.');
      }
    } catch (e) {
      console.error('Error leyendo usuarios de Firestore:', e);
      alert('Error al conectar con Firestore. Revisa tu conexión o las reglas de la base de datos.');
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
      if (this.productos.length === 0) {
        this.cargarProductosDirecto();
      }
      if (this.todasLasVentas.length === 0 || this.listaClientes.length === 0) {
        this.cargarClientesYVentasDirecto();
      } else {
        this.calcularCorteTurno();
      }
      this.cdr.markForCheck();
      this.enfocarBuscador();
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

  private normalizarTexto(texto: any): string {
    return String(texto || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  filtrarProductos(): void {
    const termino = this.normalizarTexto(this.busqueda);

    if (!termino) {
      this.productosFiltrados = [...this.productos];
      this.cdr.markForCheck();
      return;
    }

    const palabras = termino.split(/\s+/).filter(Boolean);

    this.productosFiltrados = this.productos.filter((p: any) => {
      const textoProducto = this.normalizarTexto(
        `${p.nombre || ''} ${p.codigoBarras || ''} ${p.categoria || ''} ${p.descripcion || ''}`
      );
      return palabras.every(palabra => textoProducto.includes(palabra));
    });

    this.cdr.markForCheck();
  }

  agregarPrimerResultado(): void {
    const termino = this.normalizarTexto(this.busqueda);
    if (!termino) return;

    const coincidenciaExactaCodigo = this.productos.find(
      p => p.codigoBarras && this.normalizarTexto(p.codigoBarras) === termino
    );

    if (coincidenciaExactaCodigo) {
      this.agregarAlCarrito(coincidenciaExactaCodigo);
      this.busqueda = '';
      this.filtrarProductos();
      this.enfocarBuscador();
      return;
    }

    if (this.productosFiltrados.length === 1) {
      this.agregarAlCarrito(this.productosFiltrados[0]);
      this.busqueda = '';
      this.filtrarProductos();
      this.enfocarBuscador();
    }
  }

  agregarAlCarrito(producto: Producto): void {
    const stockDisponible = Number(producto.stock) || 0;
    const precioUnitario = Number(producto.precio) || 0;

    if (stockDisponible <= 0) {
      alert('Este producto está agotado.');
      this.enfocarBuscador();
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
        this.enfocarBuscador();
        return;
      }
    } else {
      this.carrito = [
        ...this.carrito,
        { producto, cantidad: 1, subtotal: precioUnitario }
      ];
    }

    this.calcularTotal();
    this.busqueda = '';
    this.filtrarProductos();
    this.cdr.markForCheck();
    this.enfocarBuscador();
  }

  incrementarCantidad(index: number): void {
    const actual = this.carrito[index];
    if (!actual) return;

    const stockDisponible = Number(actual.producto.stock) || 0;
    const precioUnitario = Number(actual.producto.precio) || 0;

    if (actual.cantidad < stockDisponible) {
      const copia = [...this.carrito];
      copia[index] = {
        ...actual,
        cantidad: actual.cantidad + 1,
        subtotal: (actual.cantidad + 1) * precioUnitario
      };
      this.carrito = copia;
      this.calcularTotal();
      this.cdr.markForCheck();
    } else {
      alert('Stock máximo alcanzado');
    }
    this.enfocarBuscador();
  }

  decrementarCantidad(index: number): void {
    const actual = this.carrito[index];
    if (!actual) return;

    const precioUnitario = Number(actual.producto.precio) || 0;

    if (actual.cantidad > 1) {
      const copia = [...this.carrito];
      copia[index] = {
        ...actual,
        cantidad: actual.cantidad - 1,
        subtotal: (actual.cantidad - 1) * precioUnitario
      };
      this.carrito = copia;
      this.calcularTotal();
      this.cdr.markForCheck();
      this.enfocarBuscador();
    } else {
      this.eliminarDelCarrito(index);
    }
  }

  eliminarDelCarrito(index: number): void {
    this.carrito = this.carrito.filter((_, i) => i !== index);
    this.calcularTotal();
    this.cdr.markForCheck();
    this.enfocarBuscador();
  }

  calcularTotal(): void {
    this.total = this.carrito.reduce((acc, item) => acc + item.subtotal, 0);
  }

  abrirModalEntrada(): void {
    this.nuevaEntrada = { monto: 0, motivo: '' };
    this.mostrarModalEntrada = true;
    this.cdr.markForCheck();
  }

  async guardarEntradaDinero(): Promise<void> {
    if (!this.usuarioLogueado) return;

    const montoNum = Number(this.nuevaEntrada.monto);
    const motivoLimpio = this.nuevaEntrada.motivo.trim();

    if (!montoNum || montoNum <= 0) {
      alert('Ingresa un monto válido mayor a $0.00.');
      return;
    }

    if (!motivoLimpio) {
      alert('Especifica el motivo de la entrada de dinero.');
      return;
    }

    const registro: EntradaDinero = {
      fecha: new Date(),
      monto: montoNum,
      motivo: motivoLimpio,
      usuario: this.usuarioLogueado.nombre
    };

    try {
      await this.cartService.registrarEntradaDinero(registro);
      this.todasLasEntradas = [...this.todasLasEntradas, registro];
      this.calcularCorteTurno();
      this.mostrarModalEntrada = false;
      this.nuevaEntrada = { monto: 0, motivo: '' };
      this.cdr.markForCheck();
      alert(`💵 Entrada de $${montoNum.toFixed(2)} registrada correctamente.`);
      this.enfocarBuscador();
    } catch (e) {
      console.error(e);
      alert('Ocurrió un error al registrar la entrada de dinero.');
    }
  }

  abrirModalSalida(): void {
    this.nuevaSalida = { monto: 0, motivo: '' };
    this.mostrarModalSalida = true;
    this.cdr.markForCheck();
  }

  async guardarSalidaDinero(): Promise<void> {
    if (!this.usuarioLogueado) return;

    const montoNum = Number(this.nuevaSalida.monto);
    const motivoLimpio = this.nuevaSalida.motivo.trim();

    if (!montoNum || montoNum <= 0) {
      alert('Ingresa un monto válido mayor a $0.00.');
      return;
    }

    if (!motivoLimpio) {
      alert('Especifica el motivo de la salida de dinero.');
      return;
    }

    const registro: SalidaDinero = {
      fecha: new Date(),
      monto: montoNum,
      motivo: motivoLimpio,
      usuario: this.usuarioLogueado.nombre
    };

    try {
      await this.cartService.registrarSalidaDinero(registro);
      this.todasLasSalidas = [...this.todasLasSalidas, registro];
      this.calcularCorteTurno();
      this.mostrarModalSalida = false;
      this.nuevaSalida = { monto: 0, motivo: '' };
      this.cdr.markForCheck();
      alert(`💸 Salida de $${montoNum.toFixed(2)} registrada correctamente.`);
      this.enfocarBuscador();
    } catch (e) {
      console.error(e);
      alert('Ocurrió un error al registrar la salida de dinero.');
    }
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
        const clienteCreado = await this.cartService.agregarCliente({
          nombre: this.nuevoClienteNombre.trim(),
          telefono: '',
          direccion: '',
          limiteCredito: 0
        });
        this.listaClientes = [...this.listaClientes, clienteCreado];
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
      saldoPendiente: this.metodoPago === 'credito' ? this.total : 0,
      usuario: this.usuarioLogueado.nombre,
      metodoPago: this.metodoPago,
      montoRecibido: this.metodoPago === 'efectivo' ? this.montoRecibido : undefined,
      cambio: this.metodoPago === 'efectivo' ? this.cambioCalculado : undefined,
      referenciaTarjeta: this.metodoPago === 'tarjeta' ? this.referenciaTarjeta : undefined,
      clienteNombre: this.metodoPago === 'credito' ? clienteFinal : undefined,
      estadoCredito: this.metodoPago === 'credito' ? 'pendiente' : undefined
    };

    try {
      const idGenerado = await this.cartService.realizarVenta(nuevaVenta);
      nuevaVenta.id = idGenerado;

      this.todasLasVentas = [nuevaVenta, ...this.todasLasVentas];
      if (this.metodoPago === 'credito') {
        this.listaVentasCredito = this.todasLasVentas.filter(v => v.metodoPago === 'credito');
      }
      this.calcularCorteTurno();

      this.mostrarModalCobro = false;
      this.carrito = [];
      this.total = 0;
      this.cdr.markForCheck();

      const deseaImprimir = confirm('✅ ¡Venta cobrada con éxito!\n\n¿Deseas imprimir el ticket?');
      if (deseaImprimir) {
        this.exportarTicketPDF(nuevaVenta);
      }
      this.enfocarBuscador();
    } catch (e) {
      console.error(e);
      alert('Ocurrió un error al registrar la venta.');
    }
  }

  calcularCorteTurno(): void {
    if (!this.usuarioLogueado) return;

    this.ventasTurnoActual = this.todasLasVentas.filter(v => v.usuario === this.usuarioLogueado?.nombre);
    this.entradasTurnoActual = this.todasLasEntradas.filter(e => e.usuario === this.usuarioLogueado?.nombre);
    this.salidasTurnoActual = this.todasLasSalidas.filter(s => s.usuario === this.usuarioLogueado?.nombre);

    let ef = 0;
    let tj = 0;
    let cr = 0;
    let ent = 0;
    let sal = 0;

    for (const v of this.ventasTurnoActual) {
      if (v.metodoPago === 'efectivo') ef += Number(v.total) || 0;
      else if (v.metodoPago === 'tarjeta') tj += Number(v.total) || 0;
      else if (v.metodoPago === 'credito') cr += Number(v.total) || 0;
    }

    for (const e of this.entradasTurnoActual) {
      ent += Number(e.monto) || 0;
    }

    for (const s of this.salidasTurnoActual) {
      sal += Number(s.monto) || 0;
    }

    const efectivoNeto = Math.max(0, ef + ent - sal);

    this.resumenCorte = {
      fechaCierre: new Date(),
      usuario: this.usuarioLogueado.nombre,
      totalEfectivo: efectivoNeto,
      totalTarjeta: tj,
      totalCredito: cr,
      totalEntradas: ent,
      totalSalidas: sal,
      totalVentas: efectivoNeto + tj,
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
          ${venta?.clienteNombre ? `<div><strong>Cliente:</strong> ${venta.clienteNombre}</div>` : ''} ${venta?.referenciaTarjeta ? `<div><strong>Ref. Tarjeta:</strong> ${venta.referenciaTarjeta}</div>` : ''}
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
            Recibido: $${Number(venta.montoRecibido).toFixed(2)} \vert{} Cambio:$${Number(venta.cambio || 0).toFixed(2)}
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

  exportarCortePDF(): void {
    const fecha = new Date().toLocaleString('es-MX');
    const cajero = this.resumenCorte.usuario || this.usuarioLogueado?.nombre || 'Cajero';

    const entradasHTML = this.entradasTurnoActual.length > 0
      ? this.entradasTurnoActual.map(e => `
          <tr>
            <td style="padding: 3px 0;">${e.motivo}</td>
            <td style="text-align: right; padding: 3px 0;">+$${Number(e.monto).toFixed(2)}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="2" style="color: #64748b; padding: 3px 0;">Sin entradas registradas</td></tr>`;

    const salidasHTML = this.salidasTurnoActual.length > 0
      ? this.salidasTurnoActual.map(s => `
          <tr>
            <td style="padding: 3px 0;">${s.motivo}</td>
            <td style="text-align: right; padding: 3px 0;">-$${Number(s.monto).toFixed(2)}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="2" style="color: #64748b; padding: 3px 0;">Sin salidas registradas</td></tr>`;

    const ventanaPDF = window.open('', '_blank', 'width=420,height=700');
    if (!ventanaPDF) {
      alert('Permite las ventanas emergentes en tu navegador para imprimir o guardar el ticket de corte.');
      return;
    }

    ventanaPDF.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Corte_Turno_${cajero}_${Date.now()}</title>
        <style>
          body {
            font-family: 'Courier New', Courier, monospace;
            width: 300px;
            margin: 20px auto;
            color: #0f172a;
            font-size: 13px;
          }
          .header { text-align: center; border-bottom: 1px dashed #334155; padding-bottom: 10px; margin-bottom: 10px; }
          .header h2 { margin: 0; font-size: 19px; }
          .info { font-size: 12px; margin-bottom: 10px; border-bottom: 1px dashed #334155; padding-bottom: 8px; }
          .section-title { font-weight: bold; margin: 10px 0 4px 0; border-bottom: 1px solid #334155; padding-bottom: 2px; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          td { padding: 4px 0; }
          .total-box { border-top: 1px dashed #334155; border-bottom: 1px dashed #334155; margin-top: 10px; padding: 10px 0; font-size: 15px; font-weight: bold; display: flex; justify-content: space-between; }
          .footer { text-align: center; margin-top: 20px; font-size: 11px; color: #475569; }
          @media print {
            body { margin: 0; width: 100%; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>🛒 marcatech POS</h2>
          <div>TICKET DE CORTE DE TURNO</div>
        </div>
        <div class="info">
          <div><strong>Fecha Cierre:</strong> ${fecha}</div>
          <div><strong>Cajero:</strong> ${cajero}</div>
          <div><strong>Tickets Emitidos:</strong> ${this.resumenCorte.cantidadVentas}</div>
        </div>

        <div class="section-title">RESUMEN DE MOVIMIENTOS</div>
        <table>
          <tr>
            <td>Ventas Efectivo + Entradas - Salidas:</td>
            <td style="text-align:right; font-weight:bold;">$${Number(this.resumenCorte.totalEfectivo).toFixed(2)}</td>
          </tr>
          <tr>
            <td>Ventas con Tarjeta:</td>
            <td style="text-align:right; font-weight:bold;">$${Number(this.resumenCorte.totalTarjeta).toFixed(2)}</td>
          </tr>
          <tr>
            <td>Entradas de Efectivo:</td>
            <td style="text-align:right;">+$${Number(this.resumenCorte.totalEntradas || 0).toFixed(2)}</td>
          </tr>
          <tr>
            <td>Salidas de Efectivo:</td>
            <td style="text-align:right;">-$${Number(this.resumenCorte.totalSalidas || 0).toFixed(2)}</td>
          </tr>
          <tr>
            <td>Ventas Crédito (Fiado):</td>
            <td style="text-align:right;">$${Number(this.resumenCorte.totalCredito).toFixed(2)}</td>
          </tr>
        </table>

        <div class="total-box">
          <span>TOTAL CAJA REAL:</span>
          <span>$${Number(this.resumenCorte.totalVentas).toFixed(2)}</span>
        </div>

        <div class="section-title">DETALLE DE ENTRADAS</div>
        <table>${entradasHTML}</table>

        <div class="section-title">DETALLE DE SALIDAS</div>
        <table>${salidasHTML}</table>

        <div class="footer">
          Firma del Cajero: _______________________<br><br>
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
        const deseaImprimir = confirm('✅ Corte de turno registrado correctamente.\n\n¿Deseas imprimir o exportar el ticket de corte a PDF?');
        if (deseaImprimir) {
          this.exportarCortePDF();
        }
        this.cerrarSesion();
      } catch (e) {
        console.error(e);
        alert('Error al guardar el corte de turno.');
      }
    }
  }

  async abonarCredito(venta: Venta): Promise<void> {
    if (!venta.id) return;

    const saldoActual = venta.saldoPendiente !== undefined ? Number(venta.saldoPendiente) : Number(venta.total);
    if (saldoActual <= 0 || venta.estadoCredito === 'pagado') {
      alert('Esta deuda ya está liquidada.');
      return;
    }

    const entrada = prompt(
      `Cliente: ${venta.clienteNombre}\nDeuda total: $${Number(venta.total).toFixed(2)}\nSaldo pendiente: $${saldoActual.toFixed(2)}\n\nIngresa el monto a abonar (o deja $${saldoActual.toFixed(2)} para liquidar todo):`,
      saldoActual.toFixed(2)
    );

    if (entrada === null) return;
    const montoAbono = Number(entrada);

    if (isNaN(montoAbono) || montoAbono <= 0 || montoAbono > saldoActual) {
      alert(`Ingresa un monto válido entre $0.01 y $${saldoActual.toFixed(2)}.`);
      return;
    }

    const nuevoSaldo = Number((saldoActual - montoAbono).toFixed(2));

    try {
      await this.cartService.registrarAbonoCredito(venta.id, nuevoSaldo);
      venta.saldoPendiente = nuevoSaldo;
      venta.estadoCredito = nuevoSaldo <= 0 ? 'pagado' : 'pendiente';
      this.listaVentasCredito = this.todasLasVentas.filter(v => v.metodoPago === 'credito');
      this.cdr.markForCheck();

      if (nuevoSaldo <= 0) {
        alert('✅ ¡Deuda liquidada por completo!');
      } else {
        alert(`💵 Abono de $${montoAbono.toFixed(2)} registrado. Saldo restante: $${nuevoSaldo.toFixed(2)}`);
      }
    } catch (e) {
      console.error(e);
      alert('Ocurrió un error al registrar el abono.');
    }
  }

  abrirModalCliente(): void {
    this.nuevoCliente = { nombre: '', telefono: '', direccion: '', limiteCredito: 0 };
    this.mostrarModalCliente = true;
    this.cdr.markForCheck();
  }

  async guardarNuevoCliente(): Promise<void> {
    if (this.usuarioLogueado?.rol !== 'administrador') {
      alert('Solo el administrador puede registrar clientes.');
      return;
    }

    const nombreLimpio = (this.nuevoCliente.nombre || '').trim();
    const telefonoLimpio = (this.nuevoCliente.telefono || '').trim();
    const direccionLimpia = (this.nuevoCliente.direccion || '').trim();
    const limiteNum = Number(this.nuevoCliente.limiteCredito || 0);

    if (!nombreLimpio || !telefonoLimpio || !direccionLimpia || limiteNum <= 0) {
      alert('Completa todos los datos obligatorios: Nombre, Teléfono, Dirección y Límite de Crédito mayor a $0.');
      return;
    }

    try {
      const creado = await this.cartService.agregarCliente({
        nombre: nombreLimpio,
        telefono: telefonoLimpio,
        direccion: direccionLimpia,
        limiteCredito: limiteNum
      });

      this.listaClientes = [...this.listaClientes, creado];
      this.mostrarModalCliente = false;
      this.nuevoCliente = { nombre: '', telefono: '', direccion: '', limiteCredito: 0 };
      this.cdr.markForCheck();
      alert(`Cliente ${nombreLimpio} registrado correctamente.`);
      this.enfocarBuscador();
    } catch (e) {
      console.error(e);
      alert('Ocurrió un error al guardar el cliente.');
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

    const correoDuplicado = this.listaUsuarios.some((u: any) => {
      const correoDoc = (u.correo || u.email || u.Correo || u.Email || '').toLowerCase().trim();
      return correoDoc === correoLimpio;
    });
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
    this.enfocarBuscador();
  }

  async guardarNuevoProducto(): Promise<void> {
    if (!this.nuevoProducto.nombre || this.nuevoProducto.precio <= 0) return;
    await this.cartService.agregarProducto(this.nuevoProducto);
    await this.cargarProductosDirecto();
    this.mostrarModalProducto = false;
    this.nuevoProducto = { nombre: '', precio: 0, stock: 0, codigoBarras: '' };
    this.cdr.markForCheck();
    this.enfocarBuscador();
  }
}