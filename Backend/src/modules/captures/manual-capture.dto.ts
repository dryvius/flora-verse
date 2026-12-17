import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class ManualCaptureDto {
  @ApiProperty()
  @IsString()
  @Length(1, 191)
  @Matches(/^\S+$/)
  speciesId!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 191)
  @Matches(/^\S+$/)
  sourceAssetId!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 128)
  @Matches(/^\S+$/)
  idempotencyKey!: string;
}
