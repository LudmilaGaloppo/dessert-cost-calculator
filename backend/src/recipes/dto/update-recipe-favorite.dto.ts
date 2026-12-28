import { IsBoolean } from 'class-validator';

/** Cambia la preferencia sin reemplazar ingredientes, color ni tiempos. */
export class UpdateRecipeFavoriteDto {
  @IsBoolean()
  isFavorite!: boolean;
}
