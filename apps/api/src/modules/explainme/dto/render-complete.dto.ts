import { IsString, IsNumber, IsObject, IsOptional } from 'class-validator';

export class RenderMetaDto {
  @IsOptional()
  @IsString()
  mp4Url?: string;

  @IsOptional()
  @IsNumber()
  durationMs?: number;

  @IsOptional()
  @IsString()
  resolution?: string;

  @IsOptional()
  @IsNumber()
  fps?: number;

  @IsOptional()
  @IsString()
  videoCodec?: string;

  @IsOptional()
  @IsString()
  audioCodec?: string;
}

export class RenderCompleteDto {
  @IsObject()
  render: RenderMetaDto;

  @IsOptional()
  @IsObject()
  captions?: { vttUrl?: string };

  @IsOptional()
  @IsString()
  thumbnailUrl?: string;
}
