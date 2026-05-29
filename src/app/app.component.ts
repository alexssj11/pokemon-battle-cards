import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameStateService } from './services/game-state.service';
import { HomeComponent } from './components/home/home.component';
import { DeckBuilderComponent } from './components/deck-builder/deck-builder.component';
import { BattleArenaComponent } from './components/battle-arena/battle-arena.component';
import { AuthComponent } from './components/auth/auth.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    HomeComponent,
    DeckBuilderComponent,
    BattleArenaComponent,
    AuthComponent
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class App {
  constructor(public state: GameStateService) {}

  closeModal() {
    const modal = this.state.activeModal();
    if (modal) {
      if (modal.onCancel) {
        modal.onCancel();
      } else {
        this.state.activeModal.set(null);
      }
    }
  }
}
