import { Component } from '@angular/core';
import { Caja } from './componentes/caja/caja';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [Caja],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  title = 'pos-angular';
}