import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CardDatabaseService } from '../../services/card-database.service';
import { GameStateService } from '../../services/game-state.service';
import { PokemonCard } from '../../models/card.model';
import { PokemonCardComponent } from '../pokemon-card/pokemon-card.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, PokemonCardComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit {
  showcaseCards: PokemonCard[] = [];
  activeShowcaseIndex = 0;

  constructor(
    private cardDb: CardDatabaseService,
    public state: GameStateService
  ) {}

  ngOnInit() {
    // Select Charizard, Pikachu, Mewtwo for landing showcase
    const db = this.cardDb.getAllCards();
    this.showcaseCards = db.filter(c => ['charizard', 'pikachu', 'mewtwo'].includes(c.id));
    
    // Auto rotate showcase every 4 seconds
    setInterval(() => {
      this.activeShowcaseIndex = (this.activeShowcaseIndex + 1) % this.showcaseCards.length;
    }, 4500);
  }

  setDifficulty(level: 'Fácil' | 'Medio' | 'Difícil') {
    this.state.difficulty.set(level);
  }

  startQuickPlay() {
    this.state.initializeBattle();
    this.state.gameState.set('setup');
  }

  enterDeckBuilder() {
    this.state.gameState.set('deck-builder');
  }

  enterOnlineMode() {
    this.state.gameState.set('login');
  }
}
