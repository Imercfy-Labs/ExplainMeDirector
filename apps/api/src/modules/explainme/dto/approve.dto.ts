import { IsString } from 'class-validator';

export class ApproveDto {
  @IsString()
  approvedBy: string;
}
