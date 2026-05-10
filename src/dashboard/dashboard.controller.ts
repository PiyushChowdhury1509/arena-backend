import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { SystemRole } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { ProjectMembersService } from '../project-members/project-members.service';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly membersService: ProjectMembersService,
  ) {}

  @Get('overview')
  @Roles(SystemRole.ADMIN)
  overview(@CurrentUser() user: JwtPayload) {
    return this.dashboardService.overview(user.sub);
  }

  @Get('completion-by-day')
  @Roles(SystemRole.ADMIN)
  completionByDay(@CurrentUser() user: JwtPayload) {
    return this.dashboardService.completionByDay(user.sub, 14);
  }

  @Get('my-tasks')
  myTasks(@CurrentUser() user: JwtPayload) {
    return this.dashboardService.myTasks(user.sub);
  }

  @Get('overdue')
  overdue(@CurrentUser() user: JwtPayload) {
    return this.dashboardService.overdueTasks(user.sub);
  }

  @Get('stats')
  stats(@CurrentUser() user: JwtPayload) {
    return this.dashboardService.myStats(user.sub);
  }

  @Get('project/:id/progress')
  projectProgress(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.dashboardService.projectProgress(id, user.sub);
  }

  @Get('team')
  @Roles(SystemRole.ADMIN)
  team() {
    return this.membersService.listAllEmployees();
  }

  @Get('user/:id/stats')
  @Roles(SystemRole.ADMIN)
  userStats(@Param('id', ParseObjectIdPipe) id: string) {
    return this.dashboardService.myStats(id);
  }

  @Get('user/:id/my-tasks')
  @Roles(SystemRole.ADMIN)
  userTasks(@Param('id', ParseObjectIdPipe) id: string) {
    return this.dashboardService.myTasks(id);
  }

  @Get('user/:id/overdue')
  @Roles(SystemRole.ADMIN)
  userOverdue(@Param('id', ParseObjectIdPipe) id: string) {
    return this.dashboardService.overdueTasks(id);
  }
}
