import { IsObject } from 'class-validator';

export class SaveDraftDto {
  @IsObject()
  directorJson: Record<string, unknown>;
}
