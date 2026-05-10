import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ActivityAction } from '../common/enums/activity.enum';
import { PaginatedResult } from '../common/dto/pagination.dto';
import { Activity, ActivityDocument } from './schemas/activity.schema';

export interface LogActivityInput {
  actorId: string;
  action: ActivityAction;
  entityType: string;
  entityId: string;
  projectId?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(
    @InjectModel(Activity.name) private activityModel: Model<ActivityDocument>,
  ) {}

  async log(input: LogActivityInput): Promise<void> {
    try {
      await this.activityModel.create({
        actor: new Types.ObjectId(input.actorId),
        action: input.action,
        entityType: input.entityType,
        entityId: new Types.ObjectId(input.entityId),
        project: input.projectId ? new Types.ObjectId(input.projectId) : undefined,
        metadata: input.metadata,
      });
    } catch (err) {
      this.logger.error('Failed to record activity', err as Error);
    }
  }

  async findForProject(
    projectId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResult<ActivityDocument>> {
    const filter = { project: new Types.ObjectId(projectId) };
    return this.paginate(filter, page, limit);
  }

  async findForUser(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResult<ActivityDocument>> {
    const filter = { actor: new Types.ObjectId(userId) };
    return this.paginate(filter, page, limit);
  }

  private async paginate(
    filter: Record<string, unknown>,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<ActivityDocument>> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const [items, total] = await Promise.all([
      this.activityModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .populate('actor', 'name email avatarUrl')
        .lean()
        .exec(),
      this.activityModel.countDocuments(filter),
    ]);
    return {
      items: items as ActivityDocument[],
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    };
  }
}
