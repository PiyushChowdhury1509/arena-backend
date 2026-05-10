import { Module } from '@nestjs/common';
import { ProjectMembersModule } from '../project-members/project-members.module';
import { ProjectsModule } from '../projects/projects.module';
import { TasksModule } from '../tasks/tasks.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [TasksModule, ProjectsModule, ProjectMembersModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
