import { IsString, IsIn } from 'class-validator';

export class RenderDto {
  @IsString()
  @IsIn(['draft_low', 'publish_high'])
  profile: 'draft_low' | 'publish_high';
}
