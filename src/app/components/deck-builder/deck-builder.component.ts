import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CardDatabaseService } from '../../services/card-database.service';
import { GameStateService } from '../../services/game-state.service';
import { PokemonCard, PokemonType } from '../../models/card.model';
import { PokemonCardComponent } from '../pokemon-card/pokemon-card.component';

@Component({
  selector: 'app-deck-builder',
  standalone: true,
  imports: [CommonModule, PokemonCardComponent],
  templateUrl: './deck-builder.component.html',
  styleUrl: './deck-builder.component.css'
})
export class DeckBuilderComponent implements OnInit {
  availableCards: PokemonCard[] = [];
  selectedDeck: PokemonCard[] = [];
  
  // Filtros
  selectedTypeFilter: PokemonType | 'Todos' = 'Todos';
  typesList: PokemonType[] = ['Fuego', 'Agua', 'Planta', 'Eléctrico', 'Psíquico', 'Lucha', 'Incoloro'];

  constructor(
    private cardDb: CardDatabaseService,
    private gameState: GameStateService
  ) {}

  ngOnInit() {
    this.availableCards = this.cardDb.getAllCards();
    
    // Cargar mazo desde localStorage
    const saved = localStorage.getItem('pokemon_custom_deck');
    if (saved) {
      try {
        const ids: string[] = JSON.parse(saved);
        this.selectedDeck = ids
          .map(id => this.availableCards.find(c => c.id === id))
          .filter((c): c is PokemonCard => !!c);
      } catch (e) {
        this.selectedDeck = [];
      }
    }
  }

  // Filtrar cartas
  getFilteredCards(): PokemonCard[] {
    if (this.selectedTypeFilter === 'Todos') {
      return this.availableCards;
    }
    return this.availableCards.filter(c => c.type === this.selectedTypeFilter);
  }

  setTypeFilter(type: PokemonType | 'Todos') {
    this.selectedTypeFilter = type;
  }

  // Añadir/Eliminar del mazo
  toggleCardInDeck(card: PokemonCard) {
    const existsIndex = this.selectedDeck.findIndex(c => c.id === card.id);
    if (existsIndex > -1) {
      this.selectedDeck.splice(existsIndex, 1);
    } else {
      if (this.selectedDeck.length >= 12) {
        this.gameState.showAlert('MAZO LLENO', '¡El tamaño máximo del mazo es de 12 cartas!');
        return;
      }
      this.selectedDeck.push(card);
    }
  }

  isCardSelected(card: PokemonCard): boolean {
    return this.selectedDeck.some(c => c.id === card.id);
  }

  // Estadísticas del mazo
  getAverageHp(): number {
    if (this.selectedDeck.length === 0) return 0;
    const total = this.selectedDeck.reduce((sum, c) => sum + c.hp, 0);
    return Math.round(total / this.selectedDeck.length);
  }

  getAverageDamage(): number {
    if (this.selectedDeck.length === 0) return 0;
    let count = 0;
    let total = 0;
    this.selectedDeck.forEach(c => {
      c.attacks.forEach(a => {
        if (a.damage > 0) {
          total += a.damage;
          count++;
        }
      });
    });
    return count > 0 ? Math.round(total / count) : 0;
  }

  getTypeCount(type: PokemonType): number {
    return this.selectedDeck.filter(c => c.type === type).length;
  }

  getTypePercentage(type: PokemonType): number {
    if (this.selectedDeck.length === 0) return 0;
    return Math.round((this.getTypeCount(type) / this.selectedDeck.length) * 100);
  }

  // Acciones
  saveDeckAndGoHome() {
    if (this.selectedDeck.length !== 12) {
      this.gameState.showAlert('MAZO INCOMPLETO', '¡Debes seleccionar exactamente 12 cartas para guardar tu mazo!');
      return;
    }

    const ids = this.selectedDeck.map(c => c.id);
    localStorage.setItem('pokemon_custom_deck', JSON.stringify(ids));

    this.gameState.initializeBattle(this.selectedDeck);
    this.gameState.gameState.set('home');
  }

  autoFillDeck() {
    this.selectedDeck = [];
    const shuffled = [...this.availableCards].sort(() => 0.5 - Math.random());
    this.selectedDeck = shuffled.slice(0, 12);
  }

  clearDeck() {
    this.selectedDeck = [];
  }

  goBack() {
    this.gameState.gameState.set('home');
  }
}
