import { Type } from 'class-transformer';
import { IsInt, IsString, MaxLength } from 'class-validator';

export class PickScreeningDto {
  @Type(() => Number)
  @IsInt()
  cineid: number;

  @IsString()
  @MaxLength(20)
  showid: string;
}