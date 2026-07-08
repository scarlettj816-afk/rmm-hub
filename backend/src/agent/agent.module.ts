import { Module } from '@nestjs/common';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { AlertsModule } from '../alerts/alerts.module';
import { FilesModule } from '../files/files.module';

@Module({
  imports: [AlertsModule, FilesModule],
  controllers: [AgentController],
  providers: [AgentService],
})
export class AgentModule {}
