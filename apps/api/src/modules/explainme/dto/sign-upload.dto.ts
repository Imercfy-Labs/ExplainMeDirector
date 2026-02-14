import { IsString, IsNumber, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class SignUploadFileDto {
  @IsString()
  kind: string;

  @IsString()
  fileName: string;

  @IsString()
  contentType: string;

  @IsNumber()
  contentLength: number;
}

export class SignUploadDto {
  @IsString()
  packageId: string;

  @IsNumber()
  version: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SignUploadFileDto)
  files: SignUploadFileDto[];
}
