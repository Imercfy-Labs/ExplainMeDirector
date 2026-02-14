import { Module } from '@nestjs/common';
import { ExplainMeModule } from './modules/explainme/explainme.module';

@Module({
  imports: [ExplainMeModule],
})
export class AppModule {}
