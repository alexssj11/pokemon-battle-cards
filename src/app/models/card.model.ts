export interface Attack {
  name: string;
  damage: number;
  energyCost: number;
  description: string;
  effectType?: 'heal' | 'paralyze' | 'recoil' | 'double-damage-if-hurt';
  effectValue?: number;
}

export type PokemonType = 'Fuego' | 'Agua' | 'Planta' | 'Eléctrico' | 'Psíquico' | 'Lucha' | 'Incoloro';

export interface PokemonCard {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  atk: number;  // Valor de ataque para el combate (base_stat * 2)
  def: number;  // Valor de defensa para el combate (base_stat + 20)
  type: PokemonType;
  imageUrl: string;
  attacks: Attack[];
  weakness: {
    type: PokemonType;
    multiplier: number;
  };
  resistance?: {
    type: PokemonType;
    value: number;
  };
  rarity: 'Común' | 'Poco Común' | 'Rara' | 'Ultra-Rara';
  isHolo: boolean;
  
  // Estado de batalla (se inicializa durante el juego)
  attachedEnergy: number;
  damageTaken: number;
  statusEffect: 'Ninguno' | 'Paralizado';
  hasDoubleAttack?: boolean; // Flag para ataque doble de tipo Eléctrico
  hasShield?: boolean;        // Flag para escudo de tipo Lucha o Incoloro
}
