import { IsEnum, IsMongoId, IsOptional } from 'class-validator';
import { ProjectRole } from '../../common/enums/role.enum';

export class AddMemberDto {
  @IsMongoId()
  userId: string;

  @IsOptional()
  @IsEnum(ProjectRole)
  role?: ProjectRole = ProjectRole.MEMBER;
}

export class UpdateMemberRoleDto {
  @IsEnum(ProjectRole)
  role: ProjectRole;
}
