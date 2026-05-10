import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { ActivityService } from './activity.service';

@Controller('activity')
@UseGuards(JwtAuthGuard)
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get('me')
  myActivity(@CurrentUser() user: JwtPayload, @Query() pagination: PaginationDto) {
    return this.activityService.findForUser(user.sub, pagination.page, pagination.limit);
  }

  @Get('project/:projectId')
  forProject(
    @Param('projectId', ParseObjectIdPipe) projectId: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.activityService.findForProject(projectId, pagination.page, pagination.limit);
  }
}
