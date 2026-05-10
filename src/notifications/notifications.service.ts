import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PaginatedResult } from '../common/dto/pagination.dto';
import { NotificationType } from '../common/enums/activity.enum';
import { Notification, NotificationDocument } from './schemas/notification.schema';

export interface CreateNotificationInput {
  recipientId: string;
  actorId?: string;
  type: NotificationType;
  message: string;
  projectId?: string;
  taskId?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name)
    private notificationModel: Model<NotificationDocument>,
  ) {}

  async notify(input: CreateNotificationInput): Promise<void> {
    if (input.actorId && input.actorId === input.recipientId) {
      return;
    }
    try {
      await this.notificationModel.create({
        recipient: new Types.ObjectId(input.recipientId),
        actor: input.actorId ? new Types.ObjectId(input.actorId) : undefined,
        type: input.type,
        message: input.message,
        project: input.projectId ? new Types.ObjectId(input.projectId) : undefined,
        task: input.taskId ? new Types.ObjectId(input.taskId) : undefined,
      });
    } catch (err) {
      this.logger.error('Failed to record notification', err as Error);
    }
  }

  async notifyMany(
    recipientIds: string[],
    base: Omit<CreateNotificationInput, 'recipientId'>,
  ): Promise<void> {
    await Promise.all(
      recipientIds.map((id) => this.notify({ ...base, recipientId: id })),
    );
  }

  async findForUser(
    userId: string,
    page = 1,
    limit = 20,
    unreadOnly = false,
  ): Promise<PaginatedResult<NotificationDocument>> {
    const filter: Record<string, unknown> = { recipient: new Types.ObjectId(userId) };
    if (unreadOnly) filter.read = false;
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const [items, total] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .populate('actor', 'name email avatarUrl')
        .populate('project', 'name')
        .populate('task', 'title')
        .lean()
        .exec(),
      this.notificationModel.countDocuments(filter),
    ]);
    return {
      items: items as NotificationDocument[],
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    };
  }

  countUnread(userId: string) {
    return this.notificationModel
      .countDocuments({ recipient: new Types.ObjectId(userId), read: false })
      .exec();
  }

  async markAsRead(userId: string, id: string) {
    const updated = await this.notificationModel
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id), recipient: new Types.ObjectId(userId) },
        { read: true },
        { new: true },
      )
      .lean()
      .exec();
    if (!updated) throw new NotFoundException('Notification not found');
    return updated;
  }

  async markAllAsRead(userId: string) {
    const res = await this.notificationModel.updateMany(
      { recipient: new Types.ObjectId(userId), read: false },
      { read: true },
    );
    return { modified: res.modifiedCount };
  }
}
