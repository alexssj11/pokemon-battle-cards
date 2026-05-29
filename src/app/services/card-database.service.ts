import { Injectable } from '@angular/core';
import { PokemonCard } from '../models/card.model';

@Injectable({
  providedIn: 'root',
})
export class CardDatabaseService {
  private readonly database: PokemonCard[] = [
    {
      id: 'pikachu',
      name: 'Pikachu',
      hp: 70,
      maxHp: 70,
      atk: 60,
      def: 50,
      type: 'Eléctrico',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
      attacks: [
        { name: 'Impactrueno', damage: 30, energyCost: 1, description: 'Tiene una probabilidad del 40% de paralizar al enemigo.', effectType: 'paralyze', effectValue: 0.4 },
        { name: 'Rayo', damage: 80, energyCost: 3, description: 'Inflige gran daño pero causa 20 de daño de retroceso a Pikachu.', effectType: 'recoil', effectValue: 20 }
      ],
      weakness: { type: 'Lucha', multiplier: 2 },
      rarity: 'Común',
      isHolo: false,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'charizard',
      name: 'Charizard',
      hp: 170,
      maxHp: 170,
      atk: 150,
      def: 120,
      type: 'Fuego',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/6.png',
      attacks: [
        { name: 'Cuchillada', damage: 50, energyCost: 2, description: 'Un rápido ataque de garras afiladas.' },
        { name: 'Envite Ígneo', damage: 130, energyCost: 4, description: 'Inflige un daño devastador pero causa 30 de daño de retroceso a sí mismo.', effectType: 'recoil', effectValue: 30 }
      ],
      weakness: { type: 'Agua', multiplier: 2 },
      rarity: 'Ultra-Rara',
      isHolo: true,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'blastoise',
      name: 'Blastoise',
      hp: 180,
      maxHp: 180,
      atk: 120,
      def: 160,
      type: 'Agua',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/9.png',
      attacks: [
        { name: 'Pistola Agua', damage: 40, energyCost: 2, description: 'Dispara un potente chorro de agua.' },
        { name: 'Hidrobomba', damage: 100, energyCost: 4, description: 'Lanza un chorro a alta presión. Cura 30 PS a Blastoise.', effectType: 'heal', effectValue: 30 }
      ],
      weakness: { type: 'Eléctrico', multiplier: 2 },
      rarity: 'Rara',
      isHolo: true,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'venusaur',
      name: 'Venusaur',
      hp: 180,
      maxHp: 180,
      atk: 110,
      def: 150,
      type: 'Planta',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/3.png',
      attacks: [
        { name: 'Hoja Afilada', damage: 40, energyCost: 2, description: 'Hojas afiladas cortan al oponente.' },
        { name: 'Rayo Solar', damage: 90, energyCost: 4, description: 'Absorbe luz solar y dispara un haz potente. Restaura 40 PS.', effectType: 'heal', effectValue: 40 }
      ],
      weakness: { type: 'Fuego', multiplier: 2 },
      rarity: 'Rara',
      isHolo: true,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'mewtwo',
      name: 'Mewtwo',
      hp: 150,
      maxHp: 150,
      atk: 160,
      def: 110,
      type: 'Psíquico',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/150.png',
      attacks: [
        { name: 'Psicocorte', damage: 40, energyCost: 2, description: 'Una onda psíquica cortante.' },
        { name: 'Onda Mental', damage: 110, energyCost: 3, description: 'Rompe la barrera mental del rival. ¡Si Mewtwo está herido, el daño se duplica!', effectType: 'double-damage-if-hurt' }
      ],
      weakness: { type: 'Psíquico', multiplier: 2 },
      rarity: 'Ultra-Rara',
      isHolo: true,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'eevee',
      name: 'Eevee',
      hp: 60,
      maxHp: 60,
      atk: 50,
      def: 50,
      type: 'Incoloro',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/133.png',
      attacks: [
        { name: 'Rapidez', damage: 30, energyCost: 1, description: 'Ataque rápido de estrellas que nunca falla.' },
        { name: 'Mordisco', damage: 50, energyCost: 2, description: 'Muerde fuertemente al enemigo.' }
      ],
      weakness: { type: 'Lucha', multiplier: 2 },
      rarity: 'Común',
      isHolo: false,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'gengar',
      name: 'Gengar',
      hp: 120,
      maxHp: 120,
      atk: 110,
      def: 80,
      type: 'Psíquico',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/94.png',
      attacks: [
        { name: 'Garra Umbría', damage: 45, energyCost: 2, description: 'Ataca con garras formadas desde las sombras.' },
        { name: 'Bola Sombra', damage: 85, energyCost: 3, description: 'Lanza una esfera oscura con 30% de probabilidad de paralizar.', effectType: 'paralyze', effectValue: 0.3 }
      ],
      weakness: { type: 'Psíquico', multiplier: 2 },
      rarity: 'Poco Común',
      isHolo: false,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'lucario',
      name: 'Lucario',
      hp: 130,
      maxHp: 130,
      atk: 130,
      def: 90,
      type: 'Lucha',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/448.png',
      attacks: [
        { name: 'Esfera Aural', damage: 55, energyCost: 2, description: 'Dispara una ráfaga de aura interna.' },
        { name: 'A Bocajarro', damage: 105, energyCost: 3, description: 'Un combate cuerpo a cuerpo implacable. Recibe 20 de daño de retroceso.', effectType: 'recoil', effectValue: 20 }
      ],
      weakness: { type: 'Psíquico', multiplier: 2 },
      rarity: 'Rara',
      isHolo: true,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'gyarados',
      name: 'Gyarados',
      hp: 190,
      maxHp: 190,
      atk: 140,
      def: 130,
      type: 'Agua',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/130.png',
      attacks: [
        { name: 'Cascada', damage: 60, energyCost: 2, description: 'Embiste con fuerza bajo un torrente de agua.' },
        { name: 'Hiperrayo', damage: 120, energyCost: 4, description: 'Un rayo de energía extremadamente destructivo.' }
      ],
      weakness: { type: 'Eléctrico', multiplier: 2 },
      rarity: 'Rara',
      isHolo: true,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'rayquaza',
      name: 'Rayquaza',
      hp: 200,
      maxHp: 200,
      atk: 170,
      def: 140,
      type: 'Incoloro',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/384.png',
      attacks: [
        { name: 'Pulso Dragón', damage: 60, energyCost: 2, description: 'Dispara un haz potente de energía dracónica.' },
        { name: 'Enfado', damage: 110, energyCost: 3, description: 'Lanza un ataque rabioso. ¡Si Rayquaza está herido, inflige el doble de daño!', effectType: 'double-damage-if-hurt' }
      ],
      weakness: { type: 'Eléctrico', multiplier: 2 },
      rarity: 'Ultra-Rara',
      isHolo: true,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'machamp',
      name: 'Machamp',
      hp: 160,
      maxHp: 160,
      atk: 140,
      def: 100,
      type: 'Lucha',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/68.png',
      attacks: [
        { name: 'Sumisión', damage: 60, energyCost: 2, description: 'Somete al rival con fuerza, pero recibe 10 de daño de retroceso.', effectType: 'recoil', effectValue: 10 },
        { name: 'Puño Dinámico', damage: 110, energyCost: 3, description: 'Un puñetazo devastador con 30% de probabilidad de paralizar.', effectType: 'paralyze', effectValue: 0.3 }
      ],
      weakness: { type: 'Psíquico', multiplier: 2 },
      rarity: 'Rara',
      isHolo: false,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    },
    {
      id: 'snorlax',
      name: 'Snorlax',
      hp: 220,
      maxHp: 220,
      atk: 90,
      def: 150,
      type: 'Incoloro',
      imageUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/143.png',
      attacks: [
        { name: 'Golpe Cuerpo', damage: 50, energyCost: 3, description: 'Se deja caer pesadamente sobre el enemigo.' },
        { name: 'Descanso', damage: 0, energyCost: 2, description: 'Snorlax se duerme profundamente, ¡curando 100 PS!', effectType: 'heal', effectValue: 100 }
      ],
      weakness: { type: 'Lucha', multiplier: 2 },
      rarity: 'Poco Común',
      isHolo: false,
      attachedEnergy: 0,
      damageTaken: 0,
      statusEffect: 'Ninguno',
      hasDoubleAttack: false,
      hasShield: false
    }
  ];

  getAllCards(): PokemonCard[] {
    return this.database.map((c) => this.cloneCard(c));
  }

  getCardById(id: string): PokemonCard | undefined {
    const card = this.database.find((c) => c.id === id);
    return card ? this.cloneCard(card) : undefined;
  }

  cloneCard(card: PokemonCard): PokemonCard {
    return {
      ...card,
      attacks: card.attacks.map((a) => ({ ...a })),
      weakness: { ...card.weakness },
      resistance: card.resistance ? { ...card.resistance } : undefined,
    };
  }
}
